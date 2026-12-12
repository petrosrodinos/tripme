import { Injectable, Logger } from '@nestjs/common';
import type { SseChannel } from '@/shared/utils/sse/sse.utils';
import { GroupStreamEvents, type RemovedReason } from '../interfaces/groups.interface';

export interface Listener {
    userId: string;
    /** Agency staff watching a trip group (they see every traveller). */
    staff: boolean;
    channel: SseChannel;
}

/** Limits an event to some listeners, e.g. a traveller's position in a trip group goes to staff and the traveller only. */
export type ListenerFilter = (listener: Listener) => boolean;

/**
 * Fan-out of live group events to open SSE streams.
 *
 * In-memory: correct for a single API instance. Running several instances would need a shared
 * bus (e.g. Redis pub/sub) so an update received by one instance reaches streams held by another.
 */
@Injectable()
export class GroupRealtimeService {
    private readonly logger = new Logger(GroupRealtimeService.name);
    private readonly listeners = new Map<string, Set<Listener>>();
    /** Per-user streams (GET /invites/stream), keyed by user id. */
    private readonly userChannels = new Map<string, Set<SseChannel>>();

    /** Registers a stream; it is dropped automatically when the client disconnects. */
    subscribe(groupId: string, userId: string, channel: SseChannel, staff = false) {
        const listener: Listener = { userId, staff, channel };
        let set = this.listeners.get(groupId);
        if (!set) {
            set = new Set();
            this.listeners.set(groupId, set);
        }
        set.add(listener);
        channel.signal.addEventListener('abort', () => this.drop(groupId, listener), { once: true });
    }

    broadcast(groupId: string, event: string, data: unknown, filter?: ListenerFilter) {
        const set = this.listeners.get(groupId);
        if (!set) return;
        for (const l of set) {
            if (l.channel.closed) this.drop(groupId, l);
            else if (!filter || filter(l)) l.channel.send(event, data);
        }
    }

    broadcastMany(groupIds: string[], event: string, data: unknown, filterFor?: (groupId: string) => ListenerFilter | undefined) {
        for (const id of groupIds) this.broadcast(id, event, data, filterFor?.(id));
    }

    /** Tells a user's open streams on this group that they are no longer a member, then closes them. */
    disconnectUser(groupId: string, userId: string, reason: RemovedReason) {
        const set = this.listeners.get(groupId);
        if (!set) return;
        for (const l of set) {
            if (l.userId !== userId) continue;
            l.channel.send(GroupStreamEvents.REMOVED, { group_id: groupId, reason });
            l.channel.close();
            this.drop(groupId, l);
        }
    }

    /** Closes every stream on a deleted group. */
    closeGroup(groupId: string, reason: RemovedReason = 'deleted') {
        const set = this.listeners.get(groupId);
        if (!set) return;
        for (const l of set) {
            l.channel.send(GroupStreamEvents.REMOVED, { group_id: groupId, reason });
            l.channel.close();
        }
        this.listeners.delete(groupId);
    }

    /** Registers a user's personal stream (all their tabs / devices); dropped when the client disconnects. */
    subscribeUser(userId: string, channel: SseChannel) {
        let set = this.userChannels.get(userId);
        if (!set) {
            set = new Set();
            this.userChannels.set(userId, set);
        }
        set.add(channel);
        channel.signal.addEventListener('abort', () => this.dropUser(userId, channel), { once: true });
    }

    /** Sends an event to every open personal stream of these users. */
    notifyUsers(userIds: Iterable<string | null | undefined>, event: string, data: unknown) {
        for (const userId of new Set(userIds)) {
            if (!userId) continue;
            for (const channel of this.userChannels.get(userId) ?? []) {
                if (channel.closed) this.dropUser(userId, channel);
                else channel.send(event, data);
            }
        }
    }

    /** Open streams (all groups), for diagnostics. */
    get size() {
        let n = 0;
        for (const set of this.listeners.values()) n += set.size;
        return n;
    }

    private dropUser(userId: string, channel: SseChannel) {
        const set = this.userChannels.get(userId);
        if (!set) return;
        set.delete(channel);
        if (!set.size) this.userChannels.delete(userId);
    }

    private drop(groupId: string, listener: Listener) {
        const set = this.listeners.get(groupId);
        if (!set) return;
        set.delete(listener);
        if (!set.size) this.listeners.delete(groupId);
        this.logger.debug(`Stream closed (group ${groupId}); ${this.size} open`);
    }
}
