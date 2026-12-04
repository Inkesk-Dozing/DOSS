import mongoose, { Schema } from 'mongoose';

const UserSchema = new Schema(
  {
    _id: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    full_name: { type: String, required: true, trim: true, minlength: 1 },
    password_hash: { type: String, required: true },
    role: { type: String, enum: ['user', 'admin'], default: 'user', required: true },
    quota_bytes: { type: Number, default: 1073741824, min: 1048576 },
    refresh_tokens: { type: [String], default: [] },
    created_at: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

const BucketSchema = new Schema(
  {
    _id: { type: String, required: true },
    owner_id: { type: String, ref: 'User', required: true, index: true },
    name: { type: String, required: true, lowercase: true, trim: true, minlength: 3 },
    visibility: { type: String, enum: ['private', 'public'], default: 'private' },
    created_at: { type: Date, default: Date.now },
  },
  { versionKey: false }
);
BucketSchema.index({ owner_id: 1, name: 1 }, { unique: true });

const ChunkSubSchema = new Schema(
  {
    id: { type: String, required: true },
    chunk_index: { type: Number, required: true },
    size_bytes: { type: Number, required: true },
    sha256: { type: String, required: true },
    node_ids: { type: [String], default: [] },
  },
  { _id: false }
);

const ObjectSchema = new Schema(
  {
    _id: { type: String, required: true },
    bucket_id: { type: String, ref: 'Bucket', required: true, index: true },
    owner_id: { type: String, ref: 'User', required: true, index: true },
    key: { type: String, required: true },
    content_type: { type: String, default: 'application/octet-stream' },
    size_bytes: { type: Number, required: true, min: 0 },
    sha256: { type: String, required: true },
    chunk_count: { type: Number, required: true, min: 1 },
    replication_factor: { type: Number, required: true, min: 1 },
    is_public: { type: Boolean, default: false },
    is_viewable: { type: Boolean, default: false },
    chunks: { type: [ChunkSubSchema], default: [] },
    created_at: { type: Date, default: Date.now },
  },
  { versionKey: false }
);
ObjectSchema.index({ bucket_id: 1, created_at: -1 });
ObjectSchema.index({ owner_id: 1, bucket_id: 1 });

const StorageNodeSchema = new Schema(
  {
    _id: { type: String, required: true },
    grpc_addr: { type: String, required: true },
    status: { type: String, enum: ['HEALTHY', 'DEGRADED', 'OFFLINE'], default: 'HEALTHY' },
    used_bytes: { type: Number, default: 0 },
    capacity_bytes: { type: Number, default: 10737418240 },
    chunk_count: { type: Number, default: 0 },
    latency_ms: { type: Number, default: 0 },
    last_heartbeat: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

const AuditLogSchema = new Schema(
  {
    _id: { type: String, required: true },
    actor_id: { type: String, required: true, index: true },
    actor_email: { type: String, required: true },
    action: { type: String, required: true },
    resource: { type: String, required: true },
    details: { type: String, required: true },
    created_at: { type: Date, default: Date.now, index: -1 },
  },
  { versionKey: false }
);

const ChunkBlobSchema = new Schema(
  {
    _id: { type: String, required: true }, // "<node_id>:<chunk_id>"
    node_id: { type: String, required: true, index: true },
    chunk_id: { type: String, required: true, index: true },
    data: { type: Buffer, required: true },
    sha256: { type: String, required: true },
    size_bytes: { type: Number, required: true },
    created_at: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

export const UserModel = mongoose.models.User || mongoose.model('User', UserSchema);
export const BucketModel = mongoose.models.Bucket || mongoose.model('Bucket', BucketSchema);
export const ObjectModel = mongoose.models.Object || mongoose.model('Object', ObjectSchema);
export const StorageNodeModel =
  mongoose.models.StorageNode || mongoose.model('StorageNode', StorageNodeSchema);
export const AuditLogModel =
  mongoose.models.AuditLog || mongoose.model('AuditLog', AuditLogSchema);
const UploadSessionSchema = new Schema(
  {
    _id: { type: String, required: true },
    bucket_id: { type: String, required: true },
    owner_id: { type: String, required: true },
    key: { type: String, required: true },
    content_type: { type: String, default: 'application/octet-stream' },
    size_bytes: { type: Number, required: true },
    is_public: { type: Boolean, default: false },
    is_viewable: { type: Boolean, default: false },
    total_chunks: { type: Number, required: true },
    parts: { type: [ChunkSubSchema], default: [] },
    created_at: { type: Date, default: Date.now, expires: 86400 },
  },
  { versionKey: false }
);

export const ChunkBlobModel =
  mongoose.models.ChunkBlob || mongoose.model('ChunkBlob', ChunkBlobSchema);
export const UploadSessionModel =
  mongoose.models.UploadSession || mongoose.model('UploadSession', UploadSessionSchema);
