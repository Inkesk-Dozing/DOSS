import { EventEmitter } from 'node:events';

class ClusterEventBus extends EventEmitter {}

export const clusterEvents = new ClusterEventBus();
