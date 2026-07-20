# Dark Orbit Backend Requirements

Dark Orbit is a private messaging app with four product surfaces: inner-orbit private chats, public chat rooms, story-style updates, and private snaps/media. The current Expo app uses local state for prototype behavior; production needs the services below.

## Core Principles

- Privacy first: default-hidden notification previews, private media storage, locked archives, and minimal metadata retention.
- Real-time first: messages, rooms, presence, read receipts, typing, and update views need WebSocket delivery.
- Media first: snaps, photos, and story updates need encrypted upload/download, expiry, view-once rules, and screenshot/view telemetry where platform-permitted.
- Abuse resistant: public rooms require moderation, reporting, rate limits, invite controls, and audit events.

## Suggested Services

- Auth service: phone/email login, device sessions, refresh tokens, screen-lock state, account deletion.
- Social graph service: inner-orbit contacts, blocked users, muted users, per-chat settings.
- Messaging service: one-to-one threads, message send/edit/delete, receipts, typing, search index.
- Room service: room creation, join links, membership, roles, room messages, moderation.
- Updates service: story posts, audience rules, expiry, views, replies.
- Media service: signed upload URLs, encryption metadata, thumbnails, expiry jobs.
- Notification service: push routing, stealth previews, badge counts, quiet hours.
- Realtime gateway: WebSocket fanout for messages, rooms, presence, typing, receipts, updates.
- Trust and safety service: reports, blocks, room takedowns, spam detection, rate limits.

## Data Model

### users

- id
- handle
- display_name
- avatar_media_id
- phone_hash or email_hash
- created_at
- deleted_at
- privacy_settings JSON

### devices

- id
- user_id
- platform
- push_token
- public_key
- last_seen_at
- revoked_at

### inner_orbit_contacts

- id
- owner_user_id
- contact_user_id
- nickname
- is_pinned
- is_locked
- is_muted
- created_at

### direct_threads

- id
- participant_a_id
- participant_b_id
- last_message_id
- last_message_at
- created_at

### messages

- id
- thread_type: direct or room
- thread_id
- sender_id
- message_type: text, snap, photo, system
- ciphertext or body for non-E2EE prototype
- media_id
- created_at
- edited_at
- deleted_at
- expires_at

### message_receipts

- message_id
- user_id
- delivered_at
- read_at
- viewed_at

### rooms

- id
- slug
- name
- description
- owner_user_id
- visibility: public_link or invite_only
- invite_code
- member_count
- online_count_cache
- created_at
- archived_at

### room_members

- room_id
- user_id
- role: owner, moderator, member
- joined_at
- muted_until
- banned_at

### updates

- id
- author_user_id
- update_type: text, snap, photo
- body
- media_id
- audience: inner_orbit, selected_contacts, room
- room_id
- created_at
- expires_at

### update_views

- update_id
- viewer_user_id
- viewed_at
- replied_message_id

### media_assets

- id
- owner_user_id
- bucket_key
- media_type
- byte_size
- width
- height
- duration_ms
- encryption_key_ref
- thumbnail_key
- created_at
- expires_at

## API Requirements

### Auth

- `POST /auth/start`: start OTP or email login.
- `POST /auth/verify`: verify code and create session.
- `POST /auth/refresh`: rotate access token.
- `POST /devices`: register device, push token, and public key.
- `DELETE /devices/:id`: revoke device.

### Private Chats

- `GET /threads`: list direct threads with last message, unread count, pinned/locked flags.
- `POST /threads`: create or fetch direct thread.
- `GET /threads/:id/messages?cursor=...`: paginated history.
- `POST /threads/:id/messages`: send text/media/snap.
- `POST /messages/:id/read`: mark read.
- `POST /threads/:id/settings`: pin, mute, lock, notification mode.

### Rooms

- `GET /rooms?query=...`: discover/search public rooms.
- `POST /rooms`: create room and invite link.
- `GET /rooms/:id`: room metadata.
- `POST /rooms/join`: join by invite code/link.
- `POST /rooms/:id/leave`: leave room.
- `GET /rooms/:id/messages?cursor=...`: room history.
- `POST /rooms/:id/messages`: send message to room.
- `POST /rooms/:id/share-link`: rotate or fetch invite link.
- `POST /rooms/:id/report`: report room/message/user.

### Updates and Snaps

- `GET /updates/feed`: active updates from inner orbit and joined rooms.
- `POST /updates`: create text/photo/snap update.
- `POST /updates/:id/view`: mark update viewed.
- `POST /updates/:id/reply`: reply into direct thread.
- `DELETE /updates/:id`: delete own update.

### Media

- `POST /media/upload-url`: request signed upload URL.
- `POST /media/complete`: confirm upload and create media asset.
- `GET /media/:id/download-url`: signed download URL if authorized.
- `POST /media/:id/viewed`: record snap/media view.

## Realtime Events

Use WebSocket or managed realtime infra. Events should include:

- `message.created`
- `message.deleted`
- `message.receipt.updated`
- `thread.typing.started`
- `thread.typing.stopped`
- `room.member.joined`
- `room.member.left`
- `room.message.created`
- `presence.updated`
- `update.created`
- `update.viewed`
- `media.snap.viewed`

Every event needs an idempotency key, server timestamp, actor id, authorization scope, and version.

## Security Requirements

- Access tokens short-lived; refresh tokens rotated and device-bound.
- Store push tokens per device and revoke on logout.
- Encrypt media at rest; strongly prefer client-side encryption for private chats/snaps.
- Separate metadata from content storage.
- Apply per-user rate limits for messages, room creation, invite joins, media uploads, and reports.
- Allow block, report, mute, and leave actions from every public room context.
- Expiry worker must delete expired snaps/update media and remove download authorization.
- Notification previews must respect stealth settings before sending to APNs/FCM.

## Product Acceptance Criteria

- Sending a direct message updates sender UI instantly, persists server-side, and delivers to recipient in realtime.
- Sending a snap creates media, enforces view-once/expiry rules, and updates the thread preview.
- Creating an update inserts it into the creator feed and authorized viewers' feeds.
- Creating a room returns a unique room id, slug, and invite link.
- Sharing a room link lets another authenticated user join and load room history.
- Hardware back/navigation state never exits from nested thread/room screens before returning to the parent list.
- Locked/disguised mode hides app content until unlock.

## MVP Build Order

1. Auth, device sessions, and push token registration.
2. Direct chat threads with WebSocket send/receive.
3. Media upload service for photos/snaps.
4. Updates feed with expiry.
5. Public room create/join/message/share.
6. Privacy settings, stealth notifications, and locked archives.
7. Moderation, reporting, rate limits, and admin tools.
