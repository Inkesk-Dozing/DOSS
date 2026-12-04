import mongoose from 'mongoose';
import {
  AuditLogModel,
  BucketModel,
  ObjectModel,
  StorageNodeModel,
  UploadSessionModel,
  UserModel,
} from '../models/mongooseModels.js';

export class InMemoryMetadataStore {
  constructor() {
    this.users = new Map();
    this.refreshTokens = new Map();
    this.buckets = new Map();
    this.objects = new Map();
    this.chunks = new Map();
    this.nodes = new Map();
    this.auditLogs = [];
    this.uploadSessions = new Map();
  }

  async createUser(user) {
    for (const u of this.users.values()) {
      if (u.email.toLowerCase() === user.email.toLowerCase()) {
        throw new Error('Email already registered');
      }
    }
    this.users.set(user.id, user);
    return user;
  }

  async findUserByEmail(email) {
    for (const u of this.users.values()) {
      if (u.email.toLowerCase() === email.toLowerCase()) return u;
    }
    return null;
  }

  async findUserById(id) {
    return this.users.get(id) ?? null;
  }

  async listUsers() {
    const result = [];
    for (const u of this.users.values()) {
      let used_bytes = 0;
      for (const o of this.objects.values()) {
        if (o.owner_id === u.id) used_bytes += o.size_bytes;
      }
      result.push({
        id: u.id,
        email: u.email,
        full_name: u.full_name,
        role: u.role,
        quota_bytes: u.quota_bytes,
        used_bytes,
        created_at: u.created_at,
      });
    }
    return result.sort((a, b) => a.created_at.localeCompare(b.created_at));
  }

  async updateUserQuota(userId, quotaBytes) {
    const u = this.users.get(userId);
    if (!u) throw new Error('User not found');
    u.quota_bytes = quotaBytes;
  }

  async saveRefreshToken(userId, token) {
    if (!this.refreshTokens.has(userId)) this.refreshTokens.set(userId, new Set());
    this.refreshTokens.get(userId).add(token);
  }

  async hasRefreshToken(userId, token) {
    return this.refreshTokens.get(userId)?.has(token) ?? false;
  }

  async revokeRefreshToken(userId, token) {
    if (!token) {
      this.refreshTokens.delete(userId);
    } else {
      this.refreshTokens.get(userId)?.delete(token);
    }
  }

  async createBucket(bucket) {
    for (const b of this.buckets.values()) {
      if (b.owner_id === bucket.owner_id && b.name.toLowerCase() === bucket.name.toLowerCase()) {
        throw new Error('Bucket with that name already exists');
      }
    }
    this.buckets.set(bucket.id, bucket);
    return bucket;
  }

  async listBucketsForUser(userId) {
    return Array.from(this.buckets.values())
      .filter((b) => b.owner_id === userId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async getBucket(bucketId) {
    return this.buckets.get(bucketId) ?? null;
  }

  async deleteBucket(bucketId) {
    this.buckets.delete(bucketId);
    for (const [oid, obj] of this.objects.entries()) {
      if (obj.bucket_id === bucketId) {
        this.objects.delete(oid);
        this.chunks.delete(oid);
      }
    }
  }

  async createObject(obj, chunks) {
    this.chunks.set(obj.id, chunks);
    this.objects.set(obj.id, obj);
  }

  async listObjectsInBucket(bucketId) {
    return Array.from(this.objects.values())
      .filter((o) => o.bucket_id === bucketId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async getObject(objectId) {
    return this.objects.get(objectId) ?? null;
  }

  async getChunksForObject(objectId) {
    const list = this.chunks.get(objectId) ?? [];
    return [...list].sort((a, b) => a.chunk_index - b.chunk_index);
  }

  async setObjectVisibility(objectId, isPublic) {
    const obj = this.objects.get(objectId);
    if (!obj) throw new Error('Object not found');
    obj.is_public = isPublic;
  }

  async setObjectViewable(objectId, isViewable) {
    const obj = this.objects.get(objectId);
    if (!obj) throw new Error('Object not found');
    obj.is_viewable = isViewable;
  }

  async deleteObject(objectId) {
    this.objects.delete(objectId);
    this.chunks.delete(objectId);
  }

  async upsertNode(node) {
    this.nodes.set(node.node_id, node);
  }

  async listNodes() {
    return Array.from(this.nodes.values()).sort((a, b) => a.node_id.localeCompare(b.node_id));
  }

  async getUsageDashboard(userId) {
    const quota_bytes = this.users.get(userId)?.quota_bytes ?? 1073741824;
    const userObjects = Array.from(this.objects.values()).filter((o) => o.owner_id === userId);
    const used_bytes = userObjects.reduce((acc, o) => acc + o.size_bytes, 0);

    let total_chunks = 0;
    let total_replicas = 0;
    for (const o of userObjects) {
      const cs = this.chunks.get(o.id) ?? [];
      total_chunks += cs.length;
      total_replicas += cs.reduce((acc, c) => acc + c.node_ids.length, 0);
    }

    const buckets = Array.from(this.buckets.values())
      .filter((b) => b.owner_id === userId)
      .map((b) => {
        const objs = userObjects.filter((o) => o.bucket_id === b.id);
        return {
          bucket_id: b.id,
          bucket_name: b.name,
          object_count: objs.length,
          used_bytes: objs.reduce((acc, o) => acc + o.size_bytes, 0),
        };
      });

    const utilization_percent =
      quota_bytes > 0 ? Math.round((used_bytes / quota_bytes) * 10000) / 100 : 0;

    return {
      used_bytes,
      quota_bytes,
      utilization_percent,
      total_objects: userObjects.length,
      total_chunks,
      total_replicas,
      buckets,
    };
  }

  async appendAuditLog(log) {
    this.auditLogs.push(log);
    if (this.auditLogs.length > 500) {
      this.auditLogs.splice(0, this.auditLogs.length - 500);
    }
  }

  async listAuditLogs(limit) {
    return [...this.auditLogs]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, Math.max(1, limit));
  }

  async getAdminStorageTree() {
    const users = Array.from(this.users.values()).sort((a, b) =>
      a.created_at.localeCompare(b.created_at)
    );
    return users.map((u) => {
      const userBuckets = Array.from(this.buckets.values())
        .filter((b) => b.owner_id === u.id)
        .map((b) => {
          const objs = Array.from(this.objects.values())
            .filter((o) => o.bucket_id === b.id)
            .sort((a, b2) => b2.created_at.localeCompare(a.created_at));
          return {
            id: b.id,
            name: b.name,
            visibility: b.visibility,
            used_bytes: objs.reduce((acc, o) => acc + o.size_bytes, 0),
            objects: objs,
          };
        });
      const used_bytes = userBuckets.reduce((acc, b) => acc + b.used_bytes, 0);
      return {
        id: u.id,
        email: u.email,
        full_name: u.full_name,
        role: u.role,
        quota_bytes: u.quota_bytes,
        used_bytes,
        buckets: userBuckets,
      };
    });
  }

  async createUploadSession(session) {
    this.uploadSessions.set(session.id, { ...session, parts: [] });
  }

  async getUploadSession(uploadId) {
    return this.uploadSessions.get(uploadId) ?? null;
  }

  async addUploadPart(uploadId, part) {
    const s = this.uploadSessions.get(uploadId);
    if (!s) throw new Error('Upload session not found');
    s.parts = s.parts.filter((p) => p.chunk_index !== part.chunk_index);
    s.parts.push(part);
  }

  async deleteUploadSession(uploadId) {
    this.uploadSessions.delete(uploadId);
  }
}

export class MongoMetadataStore {
  static async connect(mongoUri) {
    await mongoose.connect(mongoUri);
    return new MongoMetadataStore();
  }

  mapUser(doc) {
    return {
      id: doc._id,
      email: doc.email,
      full_name: doc.full_name,
      password_hash: doc.password_hash,
      role: doc.role,
      quota_bytes: Number(doc.quota_bytes),
      created_at: new Date(doc.created_at).toISOString(),
    };
  }

  async createUser(user) {
    const doc = await UserModel.create({
      _id: user.id,
      email: user.email,
      full_name: user.full_name,
      password_hash: user.password_hash,
      role: user.role,
      quota_bytes: user.quota_bytes,
      created_at: new Date(user.created_at),
    });
    return this.mapUser(doc);
  }

  async findUserByEmail(email) {
    const doc = await UserModel.findOne({ email: email.trim().toLowerCase() }).lean();
    return doc ? this.mapUser(doc) : null;
  }

  async findUserById(id) {
    const doc = await UserModel.findById(id).lean();
    return doc ? this.mapUser(doc) : null;
  }

  async listUsers() {
    const rows = await UserModel.aggregate([
      {
        $lookup: {
          from: 'objects',
          localField: '_id',
          foreignField: 'owner_id',
          as: 'user_objects',
        },
      },
      {
        $project: {
          id: '$_id',
          email: 1,
          full_name: 1,
          role: 1,
          quota_bytes: 1,
          used_bytes: { $sum: '$user_objects.size_bytes' },
          created_at: 1,
        },
      },
      { $sort: { created_at: 1 } },
    ]);

    return rows.map((r) => ({
      id: r.id,
      email: r.email,
      full_name: r.full_name,
      role: r.role,
      quota_bytes: Number(r.quota_bytes),
      used_bytes: Number(r.used_bytes || 0),
      created_at: new Date(r.created_at).toISOString(),
    }));
  }

  async updateUserQuota(userId, quotaBytes) {
    const res = await UserModel.updateOne({ _id: userId }, { $set: { quota_bytes: quotaBytes } });
    if (res.matchedCount === 0) throw new Error('User not found');
  }

  async saveRefreshToken(userId, token) {
    await UserModel.updateOne({ _id: userId }, { $addToSet: { refresh_tokens: token } });
  }

  async hasRefreshToken(userId, token) {
    const doc = await UserModel.findOne({ _id: userId, refresh_tokens: token }).lean();
    return Boolean(doc);
  }

  async revokeRefreshToken(userId, token) {
    if (!token) {
      await UserModel.updateOne({ _id: userId }, { $set: { refresh_tokens: [] } });
    } else {
      await UserModel.updateOne({ _id: userId }, { $pull: { refresh_tokens: token } });
    }
  }

  async createBucket(bucket) {
    await BucketModel.create({
      _id: bucket.id,
      owner_id: bucket.owner_id,
      name: bucket.name,
      visibility: bucket.visibility,
      created_at: new Date(bucket.created_at),
    });
    return bucket;
  }

  async listBucketsForUser(userId) {
    const docs = await BucketModel.find({ owner_id: userId }).sort({ created_at: -1 }).lean();
    return docs.map((d) => ({
      id: d._id,
      owner_id: d.owner_id,
      name: d.name,
      visibility: d.visibility,
      created_at: new Date(d.created_at).toISOString(),
    }));
  }

  async getBucket(bucketId) {
    const d = await BucketModel.findById(bucketId).lean();
    if (!d) return null;
    return {
      id: d._id,
      owner_id: d.owner_id,
      name: d.name,
      visibility: d.visibility,
      created_at: new Date(d.created_at).toISOString(),
    };
  }

  async deleteBucket(bucketId) {
    await ObjectModel.deleteMany({ bucket_id: bucketId });
    await BucketModel.deleteOne({ _id: bucketId });
  }

  async createObject(obj, chunks) {
    await ObjectModel.create({
      _id: obj.id,
      bucket_id: obj.bucket_id,
      owner_id: obj.owner_id,
      key: obj.key,
      content_type: obj.content_type,
      size_bytes: obj.size_bytes,
      sha256: obj.sha256,
      chunk_count: obj.chunk_count,
      replication_factor: obj.replication_factor,
      is_public: obj.is_public,
      chunks: chunks.map((c) => ({
        id: c.id,
        chunk_index: c.chunk_index,
        size_bytes: c.size_bytes,
        sha256: c.sha256,
        node_ids: c.node_ids,
      })),
      created_at: new Date(obj.created_at),
    });
  }

  async listObjectsInBucket(bucketId) {
    const docs = await ObjectModel.find({ bucket_id: bucketId })
      .select('-chunks')
      .sort({ created_at: -1 })
      .lean();
    return docs.map((d) => ({
      id: d._id,
      bucket_id: d.bucket_id,
      owner_id: d.owner_id,
      key: d.key,
      content_type: d.content_type,
      size_bytes: Number(d.size_bytes),
      sha256: d.sha256,
      chunk_count: Number(d.chunk_count),
      replication_factor: Number(d.replication_factor),
      is_public: Boolean(d.is_public),
      is_viewable: Boolean(d.is_viewable),
      created_at: new Date(d.created_at).toISOString(),
    }));
  }

  async getObject(objectId) {
    const d = await ObjectModel.findById(objectId).select('-chunks').lean();
    if (!d) return null;
    return {
      id: d._id,
      bucket_id: d.bucket_id,
      owner_id: d.owner_id,
      key: d.key,
      content_type: d.content_type,
      size_bytes: Number(d.size_bytes),
      sha256: d.sha256,
      chunk_count: Number(d.chunk_count),
      replication_factor: Number(d.replication_factor),
      is_public: Boolean(d.is_public),
      is_viewable: Boolean(d.is_viewable),
      created_at: new Date(d.created_at).toISOString(),
    };
  }

  async getChunksForObject(objectId) {
    const d = await ObjectModel.findById(objectId).select('chunks').lean();
    if (!d || !Array.isArray(d.chunks)) return [];
    return d.chunks
      .map((c) => ({
        id: c.id,
        object_id: objectId,
        chunk_index: Number(c.chunk_index),
        size_bytes: Number(c.size_bytes),
        sha256: c.sha256,
        node_ids: c.node_ids || [],
      }))
      .sort((a, b) => a.chunk_index - b.chunk_index);
  }

  async setObjectVisibility(objectId, isPublic) {
    await ObjectModel.updateOne({ _id: objectId }, { $set: { is_public: isPublic } });
  }

  async setObjectViewable(objectId, isViewable) {
    await ObjectModel.updateOne({ _id: objectId }, { $set: { is_viewable: isViewable } });
  }

  async deleteObject(objectId) {
    await ObjectModel.deleteOne({ _id: objectId });
  }

  async upsertNode(node) {
    await StorageNodeModel.updateOne(
      { _id: node.node_id },
      {
        $set: {
          grpc_addr: node.grpc_addr,
          status: node.status,
          used_bytes: node.used_bytes,
          capacity_bytes: node.capacity_bytes,
          chunk_count: node.chunk_count,
          latency_ms: node.latency_ms,
          last_heartbeat: new Date(node.last_heartbeat),
        },
      },
      { upsert: true }
    );
  }

  async listNodes() {
    const docs = await StorageNodeModel.find().sort({ _id: 1 }).lean();
    return docs.map((d) => ({
      node_id: d._id,
      grpc_addr: d.grpc_addr,
      status: d.status,
      used_bytes: Number(d.used_bytes),
      capacity_bytes: Number(d.capacity_bytes),
      chunk_count: Number(d.chunk_count),
      latency_ms: Number(d.latency_ms),
      last_heartbeat: new Date(d.last_heartbeat).toISOString(),
    }));
  }

  async getUsageDashboard(userId) {
    const user = await UserModel.findById(userId).select('quota_bytes').lean();
    const quota_bytes = Number(user?.quota_bytes ?? 1073741824);

    const [totals] = await ObjectModel.aggregate([
      { $match: { owner_id: userId } },
      {
        $project: {
          size_bytes: 1,
          chunk_count: 1,
          replica_count: {
            $sum: {
              $map: {
                input: '$chunks',
                as: 'c',
                in: { $size: '$$c.node_ids' },
              },
            },
          },
        },
      },
      {
        $group: {
          _id: null,
          total_objects: { $sum: 1 },
          used_bytes: { $sum: '$size_bytes' },
          total_chunks: { $sum: '$chunk_count' },
          total_replicas: { $sum: '$replica_count' },
        },
      },
    ]);

    const used_bytes = Number(totals?.used_bytes ?? 0);
    const total_objects = Number(totals?.total_objects ?? 0);
    const total_chunks = Number(totals?.total_chunks ?? 0);
    const total_replicas = Number(totals?.total_replicas ?? 0);

    const bucketsAgg = await BucketModel.aggregate([
      { $match: { owner_id: userId } },
      {
        $lookup: {
          from: 'objects',
          localField: '_id',
          foreignField: 'bucket_id',
          as: 'bucket_objects',
        },
      },
      {
        $project: {
          bucket_id: '$_id',
          bucket_name: '$name',
          object_count: { $size: '$bucket_objects' },
          used_bytes: { $sum: '$bucket_objects.size_bytes' },
        },
      },
    ]);

    const utilization_percent =
      quota_bytes > 0 ? Math.round((used_bytes / quota_bytes) * 10000) / 100 : 0;

    return {
      used_bytes,
      quota_bytes,
      utilization_percent,
      total_objects,
      total_chunks,
      total_replicas,
      buckets: bucketsAgg.map((b) => ({
        bucket_id: b.bucket_id,
        bucket_name: b.bucket_name,
        object_count: Number(b.object_count || 0),
        used_bytes: Number(b.used_bytes || 0),
      })),
    };
  }

  async appendAuditLog(log) {
    await AuditLogModel.create({
      _id: log.id,
      actor_id: log.actor_id,
      actor_email: log.actor_email,
      action: log.action,
      resource: log.resource,
      details: log.details,
      created_at: new Date(log.created_at),
    });
  }

  async listAuditLogs(limit) {
    const docs = await AuditLogModel.find()
      .sort({ created_at: -1 })
      .limit(Math.max(1, limit))
      .lean();
    return docs.map((d) => ({
      id: d._id,
      actor_id: d.actor_id,
      actor_email: d.actor_email,
      action: d.action,
      resource: d.resource,
      details: d.details,
      created_at: new Date(d.created_at).toISOString(),
    }));
  }

  async getAdminStorageTree() {
    const rows = await UserModel.aggregate([
      {
        $lookup: {
          from: 'buckets',
          localField: '_id',
          foreignField: 'owner_id',
          as: 'buckets',
        },
      },
      {
        $lookup: {
          from: 'objects',
          localField: '_id',
          foreignField: 'owner_id',
          as: 'all_objects',
        },
      },
      { $sort: { created_at: 1 } },
    ]);

    return rows.map((u) => {
      const objsByBucket = new Map();
      for (const o of u.all_objects || []) {
        const list = objsByBucket.get(o.bucket_id) || [];
        list.push({
          id: o._id,
          bucket_id: o.bucket_id,
          owner_id: o.owner_id,
          key: o.key,
          content_type: o.content_type,
          size_bytes: Number(o.size_bytes),
          sha256: o.sha256,
          chunk_count: Number(o.chunk_count),
          replication_factor: Number(o.replication_factor),
          is_public: Boolean(o.is_public),
          created_at: new Date(o.created_at).toISOString(),
        });
        objsByBucket.set(o.bucket_id, list);
      }

      const buckets = (u.buckets || []).map((b) => {
        const objs = (objsByBucket.get(b._id) || []).sort((a, b2) =>
          b2.created_at.localeCompare(a.created_at)
        );
        return {
          id: b._id,
          name: b.name,
          visibility: b.visibility,
          used_bytes: objs.reduce((acc, o) => acc + o.size_bytes, 0),
          objects: objs,
        };
      });

      const used_bytes = buckets.reduce((acc, b) => acc + b.used_bytes, 0);
      return {
        id: u._id,
        email: u.email,
        full_name: u.full_name,
        role: u.role,
        quota_bytes: Number(u.quota_bytes),
        used_bytes,
        buckets,
      };
    });
  }

  async createUploadSession(session) {
    await UploadSessionModel.create({
      _id: session.id,
      bucket_id: session.bucket_id,
      owner_id: session.owner_id,
      key: session.key,
      content_type: session.content_type,
      size_bytes: session.size_bytes,
      is_public: session.is_public,
      total_chunks: session.total_chunks,
      parts: [],
    });
  }

  async getUploadSession(uploadId) {
    const d = await UploadSessionModel.findById(uploadId).lean();
    if (!d) return null;
    return {
      id: d._id,
      bucket_id: d.bucket_id,
      owner_id: d.owner_id,
      key: d.key,
      content_type: d.content_type,
      size_bytes: Number(d.size_bytes),
      is_public: Boolean(d.is_public),
      is_viewable: Boolean(d.is_viewable),
      total_chunks: Number(d.total_chunks),
      parts: (d.parts || []).map((p) => ({
        id: p.id,
        chunk_index: Number(p.chunk_index),
        size_bytes: Number(p.size_bytes),
        sha256: p.sha256,
        node_ids: p.node_ids || [],
      })),
    };
  }

  async addUploadPart(uploadId, part) {
    await UploadSessionModel.updateOne({ _id: uploadId }, { $pull: { parts: { chunk_index: part.chunk_index } } });
    await UploadSessionModel.updateOne({ _id: uploadId }, { $push: { parts: part } });
  }

  async deleteUploadSession(uploadId) {
    await UploadSessionModel.deleteOne({ _id: uploadId });
  }
}
