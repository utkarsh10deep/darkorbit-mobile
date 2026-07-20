import { API_BASE_URL, CURRENT_USER_ID, REQUEST_TIMEOUT_MS } from "./config";

let activeUserId = CURRENT_USER_ID;

export function setApiUserId(userId) {
  activeUserId = userId?.trim() || CURRENT_USER_ID;
}

export function getApiUserId() {
  return activeUserId;
}

function requestId() {
  return `mobile-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
}

async function apiRequest(path, options = {}) {
  const id = requestId();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    console.log(`[dark-orbit] ${options.method ?? "GET"} ${path} request_id=${id}`);
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Request-Id": id,
        "X-User-Id": activeUserId,
        ...(options.headers ?? {})
      }
    });

    const payload = await response.json().catch(() => ({}));
    const serverRequestId = response.headers?.get?.("X-Request-Id");
    console.log(`[dark-orbit] ${options.method ?? "GET"} ${path} status=${response.status} request_id=${serverRequestId ?? id}`);

    if (!response.ok || payload.success === false) {
      throw new Error(payload.error ?? payload.message ?? `Request failed with ${response.status}`);
    }

    return payload.data ?? payload;
  } catch (error) {
    console.log(`[dark-orbit] ${options.method ?? "GET"} ${path} failed: ${error.message}`);
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function post(path, body = {}) {
  return apiRequest(path, {
    method: "POST",
    body: JSON.stringify(body)
  });
}

function put(path, body = {}) {
  return apiRequest(path, {
    method: "PUT",
    body: JSON.stringify(body)
  });
}

function avatarFor(name) {
  return name?.trim()?.[0]?.toUpperCase() ?? "?";
}

export function normalizeProfile(profile, accent = "#7AE582") {
  return {
    userId: profile.userId,
    displayName: profile.displayName ?? "Dark Orbit User",
    orbitId: profile.orbitId ?? "",
    aliases: profile.aliases ?? [],
    bio: profile.bio ?? "",
    avatarMediaId: profile.avatarMediaId ?? null,
    avatar: avatarFor(profile.displayName),
    accent,
    pictures: (profile.pictures ?? []).map((picture, index) => ({
      id: picture.id ?? `pic-${index}`,
      label: picture.label ?? "Picture",
      mediaId: picture.mediaId ?? null,
      tint: picture.tint ?? accent,
      sortOrder: picture.sortOrder ?? index
    }))
  };
}

export function normalizeRequest(request) {
  const incoming = request.direction === "INCOMING";
  const profile = incoming
    ? {
        userId: request.fromUserId,
        displayName: request.fromDisplayName,
        orbitId: request.fromOrbitId
      }
    : {
        userId: request.toUserId,
        displayName: request.toDisplayName,
        orbitId: request.toOrbitId
      };

  return {
    id: request.id,
    status: request.status,
    direction: request.direction,
    profile: normalizeProfile(profile, incoming ? "#6EE7F9" : "#A78BFA"),
    createdAt: request.createdAt
  };
}

export async function normalizeChat(summary, existingChat) {
  return {
    id: summary.id,
    peer: normalizeProfile(
      {
        userId: summary.peerUserId,
        displayName: summary.displayName,
        orbitId: summary.peerOrbitId,
        avatarMediaId: summary.avatarMediaId
      },
      existingChat?.peer?.accent ?? "#7AE582"
    ),
    unread: summary.unreadCount ?? 0,
    pinned: Boolean(summary.pinned),
    locked: Boolean(summary.locked),
    muted: Boolean(summary.muted),
    preview: summary.lastMessage ?? existingChat?.preview ?? "Chat ready",
    time: "now",
    messages: existingChat?.messages ?? []
  };
}

export function normalizeGroup(summary, existingGroup) {
  return {
    id: summary.id,
    name: summary.name,
    avatarMediaId: summary.avatarMediaId ?? null,
    accent: existingGroup?.accent ?? "#6EE7F9",
    members: existingGroup?.members ?? Array.from({ length: summary.memberCount ?? 0 }, (_, index) => ({ userId: `member-${index}` })),
    preview: summary.lastMessage ?? existingGroup?.preview ?? "Group ready",
    messages: existingGroup?.messages ?? []
  };
}

export function normalizeGroupDetail(detail, existingGroup) {
  return {
    ...normalizeGroup({ ...detail, memberCount: detail.members?.length, lastMessage: existingGroup?.preview }, existingGroup),
    members: (detail.members ?? []).map((member, index) =>
      normalizeProfile(
        {
          userId: member.userId,
          displayName: member.displayName,
          orbitId: member.orbitId,
          avatarMediaId: member.avatarMediaId
        },
        index === 0 ? "#7AE582" : "#6EE7F9"
      )
    )
  };
}

export function normalizeSettings(settings) {
  return {
    privateMode: Boolean(settings.disguiseApp),
    stealthNotifications: Boolean(settings.stealthNotifications),
    pinSet: Boolean(settings.pinSet)
  };
}

export const api = {
  health: () => apiRequest("/../actuator/health"),

  startLogin: (identifier) => post("/auth/start", { identifier }),
  verifyLogin: (challengeId, code) => post("/auth/verify", { challengeId, code }),
  registerDevice: (payload) => post("/devices", payload),

  getMe: async () => normalizeProfile(await apiRequest("/orbit/me")),
  updateMe: async (profile) =>
    normalizeProfile(
      await put("/orbit/me", {
        displayName: profile.displayName,
        orbitId: profile.orbitId,
        aliases: profile.aliases ?? [],
        bio: profile.bio ?? "",
        avatarMediaId: profile.avatarMediaId ?? null,
        pictures: profile.pictures ?? []
      })
    ),
  searchProfiles: async (query) => {
    if (!query.trim()) return [];
    const results = await apiRequest(`/orbit/search?query=${encodeURIComponent(query.trim())}`);
    return results.map((profile, index) => normalizeProfile(profile, index % 2 === 0 ? "#7AE582" : "#6EE7F9"));
  },
  sendOrbitRequest: async (targetOrbitId) => normalizeRequest(await post("/orbit/requests", { targetOrbitId })),
  getOrbitRequests: async () => (await apiRequest("/orbit/requests")).map(normalizeRequest),
  acceptOrbitRequest: async (requestId) => normalizeRequest(await post(`/orbit/requests/${requestId}/accept`)),
  declineOrbitRequest: async (requestId) => normalizeRequest(await post(`/orbit/requests/${requestId}/decline`)),
  getConnections: async () =>
    (await apiRequest("/orbit/connections")).map((connection, index) => normalizeProfile(connection, index % 2 === 0 ? "#7AE582" : "#FF477E")),

  getChats: async (existingChats = []) => {
    const summaries = await apiRequest("/chats");
    return Promise.all(summaries.map((summary) => normalizeChat(summary, existingChats.find((chat) => chat.id === summary.id))));
  },
  createChat: async (peerUserId) => {
    const chat = await post("/chats", { peerUserId });
    return normalizeChat(
      {
        id: chat.id,
        peerUserId: chat.peerUserId,
        peerOrbitId: chat.peerOrbitId,
        displayName: chat.displayName,
        avatarMediaId: chat.avatarMediaId,
        lastMessage: "Chat ready",
        unreadCount: 0
      },
      null
    );
  },
  sendChatMessage: (chatId, payload) => post(`/chats/${chatId}/messages`, payload),
  drainChatInbox: () => apiRequest("/chats/inbox"),

  getGroups: async (existingGroups = []) => {
    const summaries = await apiRequest("/groups");
    return summaries.map((summary) => normalizeGroup(summary, existingGroups.find((group) => group.id === summary.id)));
  },
  getGroup: async (groupId, existingGroup = null) => normalizeGroupDetail(await apiRequest(`/groups/${groupId}`), existingGroup),
  createGroup: async (name, memberUserIds) => normalizeGroupDetail(await post("/groups", { name, memberUserIds }), null),
  sendGroupMessage: (groupId, payload) => post(`/groups/${groupId}/messages`, payload),

  getSettings: async () => normalizeSettings(await apiRequest("/settings")),
  savePrivacySettings: (payload) => put("/settings/privacy", payload),
  updatePin: (pinHash, pinSalt) => put("/settings/pin", { pinHash, pinSalt }),

  requestUploadUrl: (payload) => post("/media/upload-url", payload),

  getVaultCategories: () => apiRequest("/vault/categories"),
  getVaultItems: (category) => apiRequest(`/vault/items${category ? `?category=${encodeURIComponent(category)}` : ""}`),
  createVaultItem: (payload) => post("/vault/items", payload)
};
