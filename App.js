import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  BackHandler,
  KeyboardAvoidingView,
  LayoutAnimation,
  PanResponder,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  UIManager,
  View
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar as ExpoStatusBar } from "expo-status-bar";
import { StatusBar as NativeStatusBar } from "react-native";
import { Feather } from "@expo/vector-icons";
import { appendLocalMessage, loadLocalMessages, loadSettings, saveSettings, updateLocalMessage } from "./src/localMessages";
import { api, normalizeGroupDetail, setApiUserId } from "./src/api";
import { subscribeToUserChats } from "./src/realtime";
import { ENABLE_INBOX_POLLING } from "./src/config";
import { registerPushNotifications } from "./src/push";

const tabs = [
  { key: "chats", label: "Chats", icon: "message-circle" },
  { key: "groups", label: "Groups", icon: "users" },
  { key: "vault", label: "Vault", icon: "lock" },
  { key: "profile", label: "Profile", icon: "user" }
];

const androidTopInset = Platform.OS === "android" ? NativeStatusBar.currentHeight ?? 0 : 0;
const accentPalette = ["#7AE582", "#6EE7F9", "#FF477E", "#A78BFA", "#F7B801", "#FF8A5B"];

if (Platform.OS === "android" && NativeStatusBar.setTranslucent) {
  NativeStatusBar.setTranslucent(false);
}

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const themeOptions = [
  { key: "dark", label: "Dark" },
  { key: "light", label: "Light" }
];

function animateFlow() {
  LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
}

const defaultProfile = {
  userId: "me",
  orbitId: "nova-274",
  displayName: "Nova",
  aliases: ["night admin", "close friends only"],
  bio: "Private by default. Reachable only if you know where to look.",
  avatar: "N",
  accent: "#7AE582",
  pictures: [
    { id: "pic-1", label: "Mirror blur", tint: "#6EE7F9" },
    { id: "pic-2", label: "Late drive", tint: "#FF477E" }
  ]
};

const searchableFallbackProfiles = [
  {
    userId: "kai",
    orbitId: "kai-404",
    displayName: "Kai",
    aliases: ["afterhours"],
    bio: "Talks in playlists and inconvenient truths.",
    avatar: "K",
    accent: "#6EE7F9",
    pictures: [{ id: "kai-pic-1", label: "low light", tint: "#6EE7F9" }]
  },
  {
    userId: "ira",
    orbitId: "ira-777",
    displayName: "Ira",
    aliases: ["soft launch"],
    bio: "Inner circle energy only.",
    avatar: "I",
    accent: "#FF477E",
    pictures: [{ id: "ira-pic-1", label: "city roof", tint: "#FF477E" }]
  },
  {
    userId: "zen",
    orbitId: "zen-313",
    displayName: "Zen",
    aliases: ["do not ss"],
    bio: "Keeps plans quiet until they are real.",
    avatar: "Z",
    accent: "#A78BFA",
    pictures: [{ id: "zen-pic-1", label: "green room", tint: "#A78BFA" }]
  }
];

function createId(prefix) {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}

function nowLabel() {
  return "now";
}

function pseudoHash(value) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash << 5) - hash + value.charCodeAt(index)) | 0;
  }
  return `local-${Math.abs(hash).toString(16)}`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatCalcValue(value) {
  if (!Number.isFinite(value)) return "Error";
  const rounded = Math.round(value * 100000000) / 100000000;
  return String(rounded).slice(0, 12);
}

function calculate(left, operator, right) {
  const a = Number(left);
  const b = Number(right);
  if (!operator) return b;
  if (operator === "+") return a + b;
  if (operator === "-") return a - b;
  if (operator === "x") return a * b;
  if (operator === "÷") return b === 0 ? NaN : a / b;
  return b;
}

const dummyApi = {
  async loadBootstrap() {
    await sleep(250);
    throw new Error("Backend intentionally disabled for mobile iteration");
  },
  async searchProfiles(query) {
    await sleep(180);
    const needle = query.trim().toLowerCase();
    if (!needle) return [];
    return searchableFallbackProfiles.filter((profile) =>
      `${profile.displayName} ${profile.orbitId} ${profile.aliases.join(" ")}`.toLowerCase().includes(needle)
    );
  },
  async saveProfile(profile) {
    await sleep(140);
    return profile;
  },
  async sendConnectionRequest(profile) {
    await sleep(160);
    return {
      id: createId("req"),
      status: "PENDING",
      direction: "OUTGOING",
      profile,
      createdAt: nowLabel()
    };
  },
  async acceptConnectionRequest(request) {
    await sleep(160);
    return {
      id: createId("chat"),
      peer: request.profile,
      unread: 0,
      pinned: false,
      locked: false,
      muted: false,
      preview: "You are now in each other's orbit.",
      time: nowLabel(),
      messages: [
        {
          id: createId("system"),
          mine: false,
          system: true,
          text: "Connection accepted. This private chat is now open.",
          time: nowLabel()
        }
      ]
    };
  }
};

function Avatar({ person, size = 52 }) {
  const avatar = person?.avatar ?? person?.displayName?.[0] ?? person?.name?.[0] ?? "?";
  return (
    <View
      style={[
        styles.avatar,
        {
          backgroundColor: person?.accent ?? "#7AE582",
          height: size,
          width: size,
          borderRadius: size / 2
        }
      ]}
    >
      <Text style={[styles.avatarText, { fontSize: Math.max(15, size * 0.36) }]}>{avatar}</Text>
    </View>
  );
}

function SplashScreen({ onDone }) {
  return (
    <SafeAreaView style={styles.safe}>
      <ExpoStatusBar style="light" />
      <LinearGradient colors={["#07110D", "#10261B", "#17101F"]} style={styles.splashScreen}>
        <View style={styles.splashMark}>
          <View style={styles.splashRingOuter}>
            <View style={styles.splashRingMid}>
              <View style={styles.splashRingInner}>
                <Feather name="moon" color="#07110D" size={34} />
              </View>
            </View>
          </View>
        </View>

        <View style={styles.splashCopy}>
          <Text style={styles.splashEyebrow}>dark orbit</Text>
          <Text style={styles.splashTitle}>Private gravity for your inner circle.</Text>
          <Text style={styles.splashText}>
            Chats, profiles, groups, and vault content for people you intentionally keep close.
          </Text>
        </View>

        <View style={styles.splashBadges}>
          {["Orbit ID only", "No public feed", "Vault mode"].map((label) => (
            <View key={label} style={styles.splashBadge}>
              <Text style={styles.splashBadgeText}>{label}</Text>
            </View>
          ))}
        </View>

        <Pressable onPress={onDone} style={styles.splashButton}>
          <Text style={styles.splashButtonText}>Enter orbit</Text>
          <Feather name="arrow-right" color="#07110D" size={18} />
        </Pressable>
      </LinearGradient>
    </SafeAreaView>
  );
}

function PrivacyGate({ onUnlock, appPin }) {
  const [armed, setArmed] = useState(false);
  const [pin, setPin] = useState("");
  const [display, setDisplay] = useState("0");
  const [storedValue, setStoredValue] = useState(null);
  const [operator, setOperator] = useState(null);
  const [freshInput, setFreshInput] = useState(true);

  function pressDigit(value) {
    setDisplay((current) => {
      if (freshInput || current === "0" || current === "Error") {
        setFreshInput(false);
        return value;
      }
      return current.length >= 12 ? current : `${current}${value}`;
    });
  }

  function pressDecimal() {
    setDisplay((current) => {
      if (freshInput || current === "Error") {
        setFreshInput(false);
        return "0.";
      }
      return current.includes(".") ? current : `${current}.`;
    });
  }

  function clearCalc() {
    setDisplay("0");
    setStoredValue(null);
    setOperator(null);
    setFreshInput(true);
  }

  function backspace() {
    setDisplay((current) => current.length <= 1 || current === "Error" ? "0" : current.slice(0, -1));
  }

  function toggleSign() {
    setDisplay((current) => current === "0" || current === "Error" ? current : current.startsWith("-") ? current.slice(1) : `-${current}`);
  }

  function percent() {
    setDisplay((current) => formatCalcValue(Number(current) / 100));
    setFreshInput(true);
  }

  function applyOperator(nextOperator) {
    if (storedValue !== null && operator && !freshInput) {
      const result = calculate(storedValue, operator, display);
      setStoredValue(formatCalcValue(result));
      setDisplay(formatCalcValue(result));
    } else {
      setStoredValue(display);
    }
    setOperator(nextOperator);
    setFreshInput(true);
  }

  function equals() {
    if (!operator || storedValue === null) return;
    const result = calculate(storedValue, operator, display);
    setDisplay(formatCalcValue(result));
    setStoredValue(null);
    setOperator(null);
    setFreshInput(true);
  }

  function pressCalcKey(key) {
    if (/^\d$/.test(key)) pressDigit(key);
    else if (key === ".") pressDecimal();
    else if (key === "C") clearCalc();
    else if (key === "⌫") backspace();
    else if (key === "±") toggleSign();
    else if (key === "%") percent();
    else if (["+", "-", "x", "÷"].includes(key)) applyOperator(key);
    else if (key === "=") equals();
  }

  function pressPinKey(key) {
    if (key === "clear") {
      setPin("");
      return;
    }
    if (key === "back") {
      setPin((current) => current.slice(0, -1));
      return;
    }
    if (key === "enter") {
      if (pin === appPin) {
        onUnlock();
      } else {
        Alert.alert("Wrong PIN", "Try again.");
        setPin("");
      }
      return;
    }
    if (pin.length < 6) setPin((current) => `${current}${key}`);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ExpoStatusBar style="light" />
      <LinearGradient colors={["#17151B", "#0B0B0F"]} style={styles.screen}>
        <View style={styles.fakeHeader}>
          <View style={styles.fakeIcon}>
            <Text style={styles.fakeIconText}>%</Text>
          </View>
          <Text style={styles.fakeName}>Percent Calc</Text>
        </View>

        <View style={styles.calculator}>
          <Text style={styles.calcLabel}>Tip + split</Text>
          <Pressable onLongPress={() => setArmed(true)} delayLongPress={650}>
            <Text style={[styles.calcDisplay, armed && styles.calcDisplayArmed]}>{armed ? "Enter PIN" : display}</Text>
          </Pressable>

          {armed ? (
            <View style={styles.pinPadWrap}>
              <View style={styles.pinDots}>
                {[0, 1, 2, 3, 4, 5].map((index) => (
                  <View key={index} style={[styles.pinDot, index < pin.length && styles.pinDotActive]} />
                ))}
              </View>
              <View style={styles.keypad}>
                {["1", "2", "3", "4", "5", "6", "7", "8", "9", "clear", "0", "back", "enter"].map((key) => (
                  <Pressable key={key} onPress={() => pressPinKey(key)} style={[styles.key, styles.pinKey, key === "enter" && styles.enterKey]}>
                    {key === "back" ? (
                      <Feather name="delete" color="#F2F2F4" size={22} />
                    ) : (
                      <Text style={[styles.keyText, key === "clear" && styles.keyTextSmall, key === "enter" && styles.enterKeyText]}>
                        {key === "clear" ? "Clear" : key === "enter" ? "Open" : key}
                      </Text>
                    )}
                  </Pressable>
                ))}
              </View>
            </View>
          ) : (
            <View style={styles.keypad}>
              {["C", "±", "%", "÷", "7", "8", "9", "x", "4", "5", "6", "-", "1", "2", "3", "+", "⌫", "0", ".", "="].map((key) => (
                <Pressable key={key} onPress={() => pressCalcKey(key)} style={[styles.key, styles.calcKey, key === "=" && styles.enterKey]}>
                  <Text style={styles.keyText}>{key}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      </LinearGradient>
    </SafeAreaView>
  );
}

function AppHeader({ title, subtitle, onSettings, onBack, selectedChat, selectedGroup, onHeaderSnap, themeMode }) {
  const inThread = selectedChat || selectedGroup;
  const iconColor = themeMode === "light" ? "#17201C" : "#F5F7F6";
  return (
    <View style={styles.appHeader}>
      <View style={styles.headerLeft}>
        {onBack ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={styles.headerAction}>
            <Feather name="arrow-left" color={iconColor} size={22} />
          </Pressable>
        ) : null}
        {selectedChat ? <Avatar person={selectedChat.peer} size={42} /> : null}
        {selectedGroup ? (
          <View style={[styles.groupIcon, { backgroundColor: selectedGroup.accent }]}>
            <Feather name="users" color="#07110D" size={20} />
          </View>
        ) : null}
        <View style={styles.headerCopy}>
          <Text style={[styles.headerTitle, themeMode === "light" && styles.headerTitleLight]}>{title}</Text>
          {subtitle ? <Text style={[styles.headerSubtitle, themeMode === "light" && styles.headerSubtitleLight]}>{subtitle}</Text> : null}
        </View>
      </View>

      <View style={styles.headerActions}>
        {inThread ? (
          <>
            {selectedChat ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Send snap" onPress={onHeaderSnap} style={styles.headerAction}>
                <Feather name="camera" color={iconColor} size={20} />
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" accessibilityLabel="Thread options" style={styles.headerAction}>
              <Feather name="more-vertical" color={iconColor} size={20} />
            </Pressable>
          </>
        ) : (
          <>
            <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={onSettings} style={styles.headerAction}>
              <Feather name="settings" color={iconColor} size={20} />
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

function ChatList({
  chats,
  requests,
  searchResults,
  connections,
  onSearchProfiles,
  onSendRequest,
  onAcceptRequest,
  onDeclineRequest,
  onSelect
}) {
  const [query, setQuery] = useState("");
  const [profileQuery, setProfileQuery] = useState("");
  const [requestView, setRequestView] = useState("incoming");

  const visibleChats = chats.filter((chat) =>
    `${chat.peer.displayName} ${chat.peer.orbitId} ${chat.preview}`.toLowerCase().includes(query.trim().toLowerCase())
  );

  const incoming = requests.filter((request) => request.direction === "INCOMING" && request.status === "PENDING");
  const outgoing = requests.filter((request) => request.direction === "OUTGOING" && request.status === "PENDING");
  const visibleRequests = requestView === "incoming" ? incoming : outgoing;

  return (
    <ScrollView contentContainerStyle={styles.listContent}>
      <View style={styles.searchBar}>
        <Feather name="search" color="#84918D" size={18} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search chats"
          placeholderTextColor="#84918D"
          style={styles.searchInput}
        />
      </View>

      <View style={styles.addConnectionBar}>
        <Feather name="user-plus" color="#7AE582" size={18} />
        <TextInput
          value={profileQuery}
          onChangeText={setProfileQuery}
          autoCapitalize="none"
          placeholder="Add by name or Orbit ID"
          placeholderTextColor="#7D8984"
          style={styles.orbitSearchInput}
        />
        <Pressable
          onPress={() => onSearchProfiles(profileQuery)}
          disabled={!profileQuery.trim()}
          style={[styles.squareAction, !profileQuery.trim() && styles.buttonDisabled]}
        >
          <Feather name="search" color="#07110D" size={18} />
        </Pressable>
      </View>

      {searchResults.length ? (
        <View style={styles.panel}>
          <Text style={styles.panelTitle}>Search results</Text>
          {searchResults.map((item) => {
            const connected = connections.some((connection) => connection.userId === item.userId);
            const pending = requests.some((request) => request.profile.userId === item.userId && request.status === "PENDING");
            return (
              <View key={item.userId} style={styles.connectionCard}>
                <Avatar person={item} size={42} />
                <View style={styles.flex}>
                  <Text style={styles.chatName}>{item.displayName}</Text>
                  <Text style={styles.panelText}>{item.orbitId} · {item.bio}</Text>
                </View>
                <Pressable
                  disabled={connected || pending}
                  style={[styles.primaryTinyButton, (connected || pending) && styles.buttonDisabled]}
                  onPress={() => onSendRequest(item)}
                >
                  <Text style={styles.primaryTinyText}>{connected ? "Added" : pending ? "Pending" : "Request"}</Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}

      <View style={styles.requestsPanel}>
        <View style={styles.rowBetween}>
          <Text style={styles.panelTitle}>Requests</Text>
          <Text style={styles.requestTotal}>{incoming.length + outgoing.length} pending</Text>
        </View>
        <View style={styles.requestTabs}>
          {[
            { key: "incoming", label: "Incoming", count: incoming.length },
            { key: "sent", label: "Sent", count: outgoing.length }
          ].map((item) => (
            <Pressable
              key={item.key}
              onPress={() => setRequestView(item.key)}
              style={[styles.requestTab, requestView === item.key && styles.requestTabActive]}
            >
              <Text style={[styles.requestTabText, requestView === item.key && styles.requestTabTextActive]}>
                {item.label} · {item.count}
              </Text>
            </Pressable>
          ))}
        </View>

        {visibleRequests.length === 0 ? (
          <View style={styles.emptyInline}>
            <Text style={styles.panelText}>
              {requestView === "incoming" ? "No incoming requests right now." : "No sent requests waiting right now."}
            </Text>
          </View>
        ) : null}

        {visibleRequests.map((request) => (
          <View key={request.id} style={styles.requestRow}>
            <Avatar person={request.profile} size={38} />
            <View style={styles.flex}>
              <Text style={styles.chatName}>{request.profile.displayName}</Text>
              <Text style={styles.panelText}>
                {requestView === "incoming"
                  ? `${request.profile.orbitId} wants to enter your orbit.`
                  : `Waiting on ${request.profile.orbitId} to accept.`}
              </Text>
            </View>
            {requestView === "incoming" ? (
              <>
                <Pressable style={styles.acceptButton} onPress={() => onAcceptRequest(request.id)}>
                  <Feather name="check" color="#07110D" size={16} />
                </Pressable>
                <Pressable style={styles.declineButton} onPress={() => onDeclineRequest(request.id)}>
                  <Feather name="x" color="#F5F7F6" size={16} />
                </Pressable>
              </>
            ) : (
              <View style={styles.pendingBadge}>
                <Text style={styles.pendingBadgeText}>Sent</Text>
              </View>
            )}
          </View>
        ))}
      </View>

      <Text style={styles.listLabel}>Private chats</Text>
      {visibleChats.length === 0 ? (
        <View style={styles.emptyState}>
          <Feather name="user-plus" color="#7AE582" size={24} />
          <Text style={styles.emptyTitle}>No private chats yet</Text>
          <Text style={styles.emptyText}>Find a profile, send a request, and chat unlocks only after acceptance.</Text>
        </View>
      ) : null}

      {visibleChats.map((chat) => (
        <Pressable key={chat.id} onPress={() => onSelect(chat.id)} style={styles.chatRow}>
          <Avatar person={chat.peer} />
          <View style={styles.chatRowBody}>
            <View style={styles.rowBetween}>
              <View style={styles.nameRow}>
                <Text style={styles.chatName}>{chat.peer.displayName}</Text>
                {chat.locked ? <Feather name="lock" color="#84918D" size={13} /> : null}
              </View>
              <Text style={[styles.chatTime, chat.unread > 0 && styles.chatTimeUnread]}>{chat.time}</Text>
            </View>
            <View style={styles.rowBetween}>
              <Text numberOfLines={1} style={styles.previewText}>{chat.preview}</Text>
              {chat.unread > 0 ? (
                <View style={styles.unreadBadge}>
                  <Text style={styles.unreadText}>{chat.unread}</Text>
                </View>
              ) : (
                <Feather name="check" color="#84918D" size={16} />
              )}
            </View>
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}

function ChatInbox({
  chats,
  requests,
  searchResults,
  connections,
  onSearchProfiles,
  onSendRequest,
  onAcceptRequest,
  onDeclineRequest,
  onSelect
}) {
  const [query, setQuery] = useState("");
  const [profileQuery, setProfileQuery] = useState("");
  const [requestView, setRequestView] = useState("incoming");
  const [trayOpen, setTrayOpen] = useState(false);

  const visibleChats = chats.filter((chat) =>
    `${chat.peer.displayName} ${chat.peer.orbitId} ${chat.preview}`.toLowerCase().includes(query.trim().toLowerCase())
  );
  const incoming = requests.filter((request) => request.direction === "INCOMING" && request.status === "PENDING");
  const outgoing = requests.filter((request) => request.direction === "OUTGOING" && request.status === "PENDING");
  const visibleRequests = requestView === "incoming" ? incoming : outgoing;
  const pendingCount = incoming.length + outgoing.length;

  const trayPanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dy) > 18 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderRelease: (_, gesture) => {
          if (gesture.dy > 34) setTrayOpen(true);
          if (gesture.dy < -34) setTrayOpen(false);
        }
      }),
    []
  );

  return (
    <ScrollView contentContainerStyle={styles.listContent}>
      <View style={styles.pullTrayWrap} {...trayPanResponder.panHandlers}>
        <Pressable onPress={() => setTrayOpen((current) => !current)} style={styles.pullHandle}>
          <View style={styles.pullHandleBar} />
          <View style={styles.pullHandleCopy}>
            <Feather name={trayOpen ? "chevron-up" : "chevron-down"} color="#7AE582" size={16} />
            <Text style={styles.pullHandleText}>
              {trayOpen ? "Hide add + requests" : pendingCount ? `${pendingCount} pending · pull for requests` : "Pull for add + requests"}
            </Text>
          </View>
        </Pressable>

        {trayOpen ? (
          <View style={styles.pullTray}>
            <View style={styles.addConnectionBar}>
              <Feather name="user-plus" color="#7AE582" size={18} />
              <TextInput
                value={profileQuery}
                onChangeText={setProfileQuery}
                autoCapitalize="none"
                placeholder="Add by name or Orbit ID"
                placeholderTextColor="#7D8984"
                style={styles.orbitSearchInput}
              />
              <Pressable
                onPress={() => onSearchProfiles(profileQuery)}
                disabled={!profileQuery.trim()}
                style={[styles.squareAction, !profileQuery.trim() && styles.buttonDisabled]}
              >
                <Feather name="search" color="#07110D" size={18} />
              </Pressable>
            </View>

            {searchResults.length ? (
              <View style={styles.panel}>
                <Text style={styles.panelTitle}>Search results</Text>
                {searchResults.map((item) => {
                  const connected = connections.some((connection) => connection.userId === item.userId);
                  const pending = requests.some((request) => request.profile.userId === item.userId && request.status === "PENDING");
                  return (
                    <View key={item.userId} style={styles.connectionCard}>
                      <Avatar person={item} size={42} />
                      <View style={styles.flex}>
                        <Text style={styles.chatName}>{item.displayName}</Text>
                        <Text style={styles.panelText}>{item.orbitId} · {item.bio}</Text>
                      </View>
                      <Pressable
                        disabled={connected || pending}
                        style={[styles.primaryTinyButton, (connected || pending) && styles.buttonDisabled]}
                        onPress={() => onSendRequest(item)}
                      >
                        <Text style={styles.primaryTinyText}>{connected ? "Added" : pending ? "Pending" : "Request"}</Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            ) : null}

            <View style={styles.requestsPanel}>
              <View style={styles.rowBetween}>
                <Text style={styles.panelTitle}>Requests</Text>
                <Text style={styles.requestTotal}>{pendingCount} pending</Text>
              </View>
              <View style={styles.requestTabs}>
                {[
                  { key: "incoming", label: "Incoming", count: incoming.length },
                  { key: "sent", label: "Sent", count: outgoing.length }
                ].map((item) => (
                  <Pressable
                    key={item.key}
                    onPress={() => setRequestView(item.key)}
                    style={[styles.requestTab, requestView === item.key && styles.requestTabActive]}
                  >
                    <Text style={[styles.requestTabText, requestView === item.key && styles.requestTabTextActive]}>
                      {item.label} · {item.count}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {visibleRequests.length === 0 ? (
                <View style={styles.emptyInline}>
                  <Text style={styles.panelText}>
                    {requestView === "incoming" ? "No incoming requests right now." : "No sent requests waiting right now."}
                  </Text>
                </View>
              ) : null}

              {visibleRequests.map((request) => (
                <View key={request.id} style={styles.requestRow}>
                  <Avatar person={request.profile} size={38} />
                  <View style={styles.flex}>
                    <Text style={styles.chatName}>{request.profile.displayName}</Text>
                    <Text style={styles.panelText}>
                      {requestView === "incoming"
                        ? `${request.profile.orbitId} wants to enter your orbit.`
                        : `Waiting on ${request.profile.orbitId} to accept.`}
                    </Text>
                  </View>
                  {requestView === "incoming" ? (
                    <>
                      <Pressable style={styles.acceptButton} onPress={() => onAcceptRequest(request.id)}>
                        <Feather name="check" color="#07110D" size={16} />
                      </Pressable>
                      <Pressable style={styles.declineButton} onPress={() => onDeclineRequest(request.id)}>
                        <Feather name="x" color="#F5F7F6" size={16} />
                      </Pressable>
                    </>
                  ) : (
                    <View style={styles.pendingBadge}>
                      <Text style={styles.pendingBadgeText}>Sent</Text>
                    </View>
                  )}
                </View>
              ))}
            </View>

            <Pressable onPress={() => setTrayOpen(false)} style={styles.collapseTrayButton}>
              <Feather name="chevron-up" color="#84918D" size={15} />
              <Text style={styles.collapseTrayText}>Swipe up or tap to close</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      <View style={styles.searchBar}>
        <Feather name="search" color="#84918D" size={18} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search chats"
          placeholderTextColor="#84918D"
          style={styles.searchInput}
        />
      </View>

      <Text style={styles.listLabel}>Private chats</Text>
      {visibleChats.length === 0 ? (
        <View style={styles.emptyState}>
          <Feather name="message-circle" color="#7AE582" size={24} />
          <Text style={styles.emptyTitle}>No private chats yet</Text>
          <Text style={styles.emptyText}>Pull down from the top to add people or review requests.</Text>
        </View>
      ) : null}

      {visibleChats.map((chat) => (
        <Pressable key={chat.id} onPress={() => onSelect(chat.id)} style={styles.chatRow}>
          <Avatar person={chat.peer} />
          <View style={styles.chatRowBody}>
            <View style={styles.rowBetween}>
              <View style={styles.nameRow}>
                <Text style={styles.chatName}>{chat.peer.displayName}</Text>
                {chat.locked ? <Feather name="lock" color="#84918D" size={13} /> : null}
              </View>
              <Text style={[styles.chatTime, chat.unread > 0 && styles.chatTimeUnread]}>{chat.time}</Text>
            </View>
            <View style={styles.rowBetween}>
              <Text numberOfLines={1} style={styles.previewText}>{chat.preview}</Text>
              {chat.unread > 0 ? (
                <View style={styles.unreadBadge}>
                  <Text style={styles.unreadText}>{chat.unread}</Text>
                </View>
              ) : (
                <Feather name="check" color="#84918D" size={16} />
              )}
            </View>
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}

function MessageStatus({ status, readReceipts, mine }) {
  if (!mine) return null;
  const delivered = status === "delivered" || status === "read";
  const read = delivered && readReceipts;
  return (
    <View style={styles.tickWrap}>
      <Feather name="check" color={read ? "#1684FF" : "#214130"} size={12} />
      {delivered ? <Feather name="check" color={read ? "#1684FF" : "#214130"} size={12} style={styles.tickSecond} /> : null}
    </View>
  );
}

function ChatThread({ chat, onSend, onSendSnap, onSendVoice, readReceipts, themeMode }) {
  const [message, setMessage] = useState("");

  function sendMessage() {
    if (!message.trim()) return;
    onSend(chat.id, message.trim());
    setMessage("");
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 84 : 0}
      style={[styles.threadScreen, themeMode === "light" && styles.threadScreenLight]}
    >
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.threadContent}>
        <View style={styles.dayPill}>
          <Text style={styles.dayPillText}>Today</Text>
        </View>
        <View style={styles.threadNotice}>
          <Feather name="lock" color="#7AE582" size={14} />
          <Text style={styles.threadNoticeText}>Messages are stored on this device in the mobile prototype.</Text>
        </View>

        {(chat.messages ?? []).map((item) => (
          <View
            key={item.id}
            style={[
              styles.bubble,
              item.system ? styles.bubbleSystem : item.mine ? styles.bubbleMine : styles.bubbleTheirs
            ]}
          >
            {item.type === "snap" || item.type === "voice" ? (
              <View style={styles.snapBubblePreview}>
                <Feather name={item.type === "voice" ? "mic" : "camera"} color={item.mine ? "#07110D" : "#7AE582"} size={22} />
                <Text style={[styles.snapBubbleText, item.mine && styles.bubbleTextMine]}>{item.text}</Text>
              </View>
            ) : (
              <Text style={[styles.bubbleText, item.mine && styles.bubbleTextMine, item.system && styles.systemText]}>{item.text}</Text>
            )}
            <View style={styles.messageMetaRow}>
              <Text style={[styles.bubbleMeta, item.mine && styles.bubbleMetaMine]}>{item.time}</Text>
              <MessageStatus status={item.status} readReceipts={readReceipts} mine={item.mine} />
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={[styles.composer, themeMode === "light" && styles.composerLight]}>
        <Pressable style={styles.snapComposerButton} onPress={() => onSendSnap(chat.id)}>
          <Feather name="camera" color="#07110D" size={19} />
        </Pressable>
        <TextInput
          value={message}
          onChangeText={setMessage}
          placeholder="Message"
          placeholderTextColor={themeMode === "light" ? "#64736D" : "#7D8984"}
          style={[styles.composerInput, themeMode === "light" && styles.composerInputLight]}
        />
        <Pressable onPress={message.trim() ? sendMessage : () => onSendVoice(chat.id)} style={styles.sendButton}>
          <Feather name={message.trim() ? "send" : "mic"} color="#07110D" size={18} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function GroupsScreen({ groups, connections, onCreateGroup, onSelectGroup }) {
  const [groupName, setGroupName] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [trayOpen, setTrayOpen] = useState(false);
  const trayPanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dy) > 18 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderRelease: (_, gesture) => {
          if (gesture.dy > 34) setTrayOpen(true);
          if (gesture.dy < -34) setTrayOpen(false);
        }
      }),
    []
  );

  function toggleMember(userId) {
    setSelectedIds((current) => current.includes(userId) ? current.filter((id) => id !== userId) : [...current, userId]);
  }

  function createGroup() {
    if (!groupName.trim() || selectedIds.length === 0) return;
    onCreateGroup(groupName.trim(), selectedIds);
    setGroupName("");
    setSelectedIds([]);
  }

  return (
    <ScrollView contentContainerStyle={styles.listContent}>
      <View style={styles.pullTrayWrap} {...trayPanResponder.panHandlers}>
        <Pressable onPress={() => setTrayOpen((current) => !current)} style={styles.pullHandle}>
          <View style={styles.pullHandleBar} />
          <View style={styles.pullHandleCopy}>
            <Feather name={trayOpen ? "chevron-up" : "chevron-down"} color="#7AE582" size={16} />
            <Text style={styles.pullHandleText}>{trayOpen ? "Hide group creator" : "Pull to create group"}</Text>
          </View>
        </Pressable>

        {trayOpen ? (
          <View style={styles.pullTray}>
            <View style={styles.panel}>
        <Text style={styles.panelTitle}>Create group</Text>
        <Text style={styles.panelText}>Groups are formed only from people already in your connection list.</Text>
        <View style={styles.orbitSearchRow}>
          <TextInput
            value={groupName}
            onChangeText={setGroupName}
            placeholder="Group name"
            placeholderTextColor="#7D8984"
            style={styles.orbitSearchInput}
          />
          <Pressable
            onPress={createGroup}
            disabled={!groupName.trim() || selectedIds.length === 0}
            style={[styles.squareAction, (!groupName.trim() || selectedIds.length === 0) && styles.buttonDisabled]}
          >
            <Feather name="plus" color="#07110D" size={18} />
          </Pressable>
        </View>

        {connections.length === 0 ? (
          <View style={styles.emptyInline}>
            <Text style={styles.panelText}>Accept or add connections before creating a group.</Text>
          </View>
        ) : (
          <View style={styles.memberPicker}>
            {connections.map((connection) => {
              const active = selectedIds.includes(connection.userId);
              return (
                <Pressable
                  key={connection.userId}
                  onPress={() => toggleMember(connection.userId)}
                  style={[styles.memberChip, active && styles.memberChipActive]}
                >
                  <Text style={[styles.memberChipText, active && styles.memberChipTextActive]}>{connection.displayName}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
            </View>

            <Pressable onPress={() => setTrayOpen(false)} style={styles.collapseTrayButton}>
              <Feather name="chevron-up" color="#84918D" size={15} />
              <Text style={styles.collapseTrayText}>Swipe up or tap to close</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      <Text style={styles.listLabel}>Your groups</Text>
      {groups.length === 0 ? (
        <View style={styles.emptyState}>
          <Feather name="users" color="#7AE582" size={24} />
          <Text style={styles.emptyTitle}>No groups yet</Text>
          <Text style={styles.emptyText}>Create a quiet group from your accepted connections.</Text>
        </View>
      ) : null}

      {groups.map((group) => (
        <Pressable key={group.id} onPress={() => onSelectGroup(group.id)} style={styles.chatRow}>
          <View style={[styles.groupIconLarge, { backgroundColor: group.accent }]}>
            <Feather name="users" color="#07110D" size={22} />
          </View>
          <View style={styles.chatRowBody}>
            <View style={styles.rowBetween}>
              <Text style={styles.chatName}>{group.name}</Text>
              <Text style={styles.chatTime}>{group.members.length} members</Text>
            </View>
            <Text numberOfLines={1} style={styles.previewText}>{group.preview}</Text>
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}

function GroupThread({ group, onSend, onSendSnap, onSendVoice, readReceipts, themeMode }) {
  const [message, setMessage] = useState("");

  function sendMessage() {
    if (!message.trim()) return;
    onSend(group.id, message.trim());
    setMessage("");
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 84 : 0}
      style={[styles.threadScreen, themeMode === "light" && styles.threadScreenLight]}
    >
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.threadContent}>
        <View style={styles.threadNotice}>
          <Feather name="users" color="#7AE582" size={14} />
          <Text style={styles.threadNoticeText}>Private group chat for accepted connections.</Text>
        </View>
        {(group.messages ?? []).map((item) => (
          <View key={item.id} style={[styles.bubble, item.mine ? styles.bubbleMine : styles.bubbleTheirs]}>
            {!item.mine ? <Text style={styles.roomAuthor}>{item.author}</Text> : null}
            {item.type === "snap" || item.type === "voice" ? (
              <View style={styles.snapBubblePreview}>
                <Feather name={item.type === "voice" ? "mic" : "camera"} color={item.mine ? "#07110D" : "#7AE582"} size={22} />
                <Text style={[styles.snapBubbleText, item.mine && styles.bubbleTextMine]}>{item.text}</Text>
              </View>
            ) : (
              <Text style={[styles.bubbleText, item.mine && styles.bubbleTextMine]}>{item.text}</Text>
            )}
            <View style={styles.messageMetaRow}>
              <Text style={[styles.bubbleMeta, item.mine && styles.bubbleMetaMine]}>{item.time}</Text>
              <MessageStatus status={item.status} readReceipts={readReceipts} mine={item.mine} />
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={[styles.composer, themeMode === "light" && styles.composerLight]}>
        <Pressable style={styles.snapComposerButton} onPress={() => onSendSnap(group.id)}>
          <Feather name="camera" color="#07110D" size={19} />
        </Pressable>
        <TextInput
          value={message}
          onChangeText={setMessage}
          placeholder={`Message ${group.name}`}
          placeholderTextColor={themeMode === "light" ? "#64736D" : "#7D8984"}
          style={[styles.composerInput, themeMode === "light" && styles.composerInputLight]}
        />
        <Pressable onPress={message.trim() ? sendMessage : () => onSendVoice(group.id)} style={styles.sendButton}>
          <Feather name={message.trim() ? "send" : "mic"} color="#07110D" size={18} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function VaultScreen({ vaultItems, onCreateVaultItem }) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("NOTES");
  const categoryOptions = [
    { key: "PICTURES", label: "Pictures", icon: "image" },
    { key: "VIDEOS", label: "Videos", icon: "video" },
    { key: "PASSWORDS", label: "Passwords", icon: "key" },
    { key: "NOTES", label: "Notes", icon: "file-text" }
  ];

  function createItem() {
    if (!title.trim()) return;
    onCreateVaultItem(category, title.trim());
    setTitle("");
  }

  return (
    <ScrollView contentContainerStyle={styles.listContent}>
      <View style={styles.vaultHero}>
        <LinearGradient colors={["#10261B", "#11101A"]} style={styles.vaultOrb}>
          <Feather name="lock" color="#7AE582" size={34} />
        </LinearGradient>
        <Text style={styles.vaultTitle}>Vault</Text>
        <Text style={styles.vaultText}>A private space for encrypted pictures, videos, notes, and username/passwords.</Text>
      </View>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>Add vault item</Text>
        <Text style={styles.panelText}>For beta wiring, the app sends a client-encrypted placeholder payload to the backend.</Text>
        <View style={styles.memberPicker}>
          {categoryOptions.map((item) => {
            const active = category === item.key;
            return (
              <Pressable key={item.key} onPress={() => setCategory(item.key)} style={[styles.memberChip, active && styles.memberChipActive]}>
                <Text style={[styles.memberChipText, active && styles.memberChipTextActive]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.orbitSearchRow}>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Item title"
            placeholderTextColor="#7D8984"
            style={styles.orbitSearchInput}
          />
          <Pressable onPress={createItem} disabled={!title.trim()} style={[styles.squareAction, !title.trim() && styles.buttonDisabled]}>
            <Feather name="plus" color="#07110D" size={18} />
          </Pressable>
        </View>
      </View>

      {vaultItems.length === 0 ? (
        <View style={styles.emptyState}>
          <Feather name="lock" color="#7AE582" size={24} />
          <Text style={styles.emptyTitle}>Vault is empty</Text>
          <Text style={styles.emptyText}>Create a test item to verify backend vault wiring.</Text>
        </View>
      ) : null}

      {vaultItems.map((item) => (
        <Pressable key={item.id} style={styles.vaultItem} onPress={() => Alert.alert(item.title, "Vault metadata is synced. Private content should remain client-encrypted.")}>
          <View style={styles.vaultItemIcon}>
            <Feather name={categoryOptions.find((option) => option.key === item.category)?.icon ?? "lock"} color="#07110D" size={20} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.chatName}>{item.title}</Text>
            <Text style={styles.previewText}>{item.category}</Text>
          </View>
          <Feather name="chevron-right" color="#84918D" size={20} />
        </Pressable>
      ))}
    </ScrollView>
  );
}

function ProfileScreen({
  profile,
  setProfile
}) {
  const [aliasDraft, setAliasDraft] = useState("");
  const [pictureDraft, setPictureDraft] = useState("");

  function update(field, value) {
    const next = { ...profile, [field]: value };
    setProfile(next);
  }

  function addAlias() {
    if (!aliasDraft.trim()) return;
    update("aliases", [...profile.aliases, aliasDraft.trim()]);
    setAliasDraft("");
  }

  function addPicture() {
    if (!pictureDraft.trim()) return;
    update("pictures", [
      ...profile.pictures,
      { id: createId("pic"), label: pictureDraft.trim(), tint: accentPalette[profile.pictures.length % accentPalette.length] }
    ]);
    setPictureDraft("");
  }

  return (
    <ScrollView contentContainerStyle={styles.listContent}>
      <View style={styles.profileHero}>
        <Avatar person={profile} size={86} />
        <Text style={styles.vaultTitle}>{profile.displayName}</Text>
        <Text style={styles.orbitIdText}>{profile.orbitId}</Text>
        <Text style={styles.vaultText}>{profile.bio}</Text>
      </View>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>Public profile</Text>
        <Text style={styles.panelText}>This is what people can see when they search your name or Orbit ID.</Text>

        <Text style={styles.fieldLabel}>Display name</Text>
        <TextInput value={profile.displayName} onChangeText={(value) => update("displayName", value)} style={styles.input} />

        <Text style={styles.fieldLabel}>Orbit ID</Text>
        <TextInput value={profile.orbitId} onChangeText={(value) => update("orbitId", value.toLowerCase())} autoCapitalize="none" style={styles.input} />

        <Text style={styles.fieldLabel}>Bio</Text>
        <TextInput
          value={profile.bio}
          onChangeText={(value) => update("bio", value)}
          multiline
          style={[styles.input, styles.bioInput]}
        />
      </View>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>Alias names</Text>
        <View style={styles.memberPicker}>
          {profile.aliases.map((alias) => (
            <Pressable
              key={alias}
              style={styles.memberChip}
              onPress={() => update("aliases", profile.aliases.filter((item) => item !== alias))}
            >
              <Text style={styles.memberChipText}>{alias}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.orbitSearchRow}>
          <TextInput
            value={aliasDraft}
            onChangeText={setAliasDraft}
            placeholder="Add alias"
            placeholderTextColor="#7D8984"
            style={styles.orbitSearchInput}
          />
          <Pressable style={[styles.squareAction, !aliasDraft.trim() && styles.buttonDisabled]} disabled={!aliasDraft.trim()} onPress={addAlias}>
            <Feather name="plus" color="#07110D" size={18} />
          </Pressable>
        </View>
      </View>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>Pictures</Text>
        <View style={styles.pictureGrid}>
          {profile.pictures.map((picture) => (
            <Pressable key={picture.id} style={[styles.pictureTile, { backgroundColor: picture.tint }]}>
              <Feather name="image" color="#07110D" size={20} />
              <Text numberOfLines={1} style={styles.pictureText}>{picture.label}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.orbitSearchRow}>
          <TextInput
            value={pictureDraft}
            onChangeText={setPictureDraft}
            placeholder="Add picture label"
            placeholderTextColor="#7D8984"
            style={styles.orbitSearchInput}
          />
          <Pressable style={[styles.squareAction, !pictureDraft.trim() && styles.buttonDisabled]} disabled={!pictureDraft.trim()} onPress={addPicture}>
            <Feather name="plus" color="#07110D" size={18} />
          </Pressable>
        </View>
      </View>

    </ScrollView>
  );
}

function SettingsScreen({
  privateMode,
  setPrivateMode,
  stealthNotifications,
  setStealthNotifications,
  readReceipts,
  setReadReceipts,
  themeMode,
  setThemeMode,
  appPin,
  setAppPin,
  devUserId,
  setDevUserId,
  backendStatus,
  onClose
}) {
  const [pinDraft, setPinDraft] = useState("");
  const [pinConfirm, setPinConfirm] = useState("");
  const [devUserDraft, setDevUserDraft] = useState(devUserId);

  useEffect(() => {
    setDevUserDraft(devUserId);
  }, [devUserId]);

  function savePin() {
    if (pinDraft.length < 4) {
      Alert.alert("PIN too short", "Use at least 4 digits.");
      return;
    }
    if (pinDraft !== pinConfirm) {
      Alert.alert("PIN mismatch", "Both PIN entries should match.");
      return;
    }
    setAppPin(pinDraft);
    setPinDraft("");
    setPinConfirm("");
    Alert.alert("PIN updated", "Your app unlock PIN has been changed.");
  }

  return (
    <ScrollView contentContainerStyle={styles.listContent}>
      <View style={styles.settingsHeaderPanel}>
        <View style={styles.rowBetween}>
          <View>
            <Text style={styles.vaultTitle}>Settings</Text>
            <Text style={styles.panelText}>App-level controls for privacy, alerts, vault access, and mobile mode.</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close settings" onPress={onClose} style={styles.headerAction}>
            <Feather name="x" color="#F5F7F6" size={22} />
          </Pressable>
        </View>
      </View>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>Privacy</Text>
        <View style={styles.settingRowInline}>
          <View style={styles.flex}>
            <Text style={styles.checkText}>Disguise app</Text>
            <Text style={styles.panelText}>Open as Percent Calc until the hidden unlock gesture is used.</Text>
          </View>
          <Switch value={privateMode} onValueChange={setPrivateMode} trackColor={{ false: "#26302C", true: "#7AE582" }} thumbColor="#FFFFFF" />
        </View>
        <View style={styles.settingRowInline}>
          <View style={styles.flex}>
            <Text style={styles.checkText}>Stealth notifications</Text>
            <Text style={styles.panelText}>Hide message previews behind generic alerts.</Text>
          </View>
          <Switch value={stealthNotifications} onValueChange={setStealthNotifications} trackColor={{ false: "#26302C", true: "#7AE582" }} thumbColor="#FFFFFF" />
        </View>
        <View style={styles.settingRowInline}>
          <View style={styles.flex}>
            <Text style={styles.checkText}>Read receipts</Text>
            <Text style={styles.panelText}>Turn delivered ticks blue after messages are read.</Text>
          </View>
          <Switch value={readReceipts} onValueChange={setReadReceipts} trackColor={{ false: "#26302C", true: "#7AE582" }} thumbColor="#FFFFFF" />
        </View>
      </View>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>Theme</Text>
        <View style={styles.themePicker}>
          {themeOptions.map((item) => {
            const active = themeMode === item.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityLabel={`${item.label} theme`}
                onPress={() => setThemeMode(item.key)}
                style={[styles.themeOption, active && styles.themeOptionActive]}
              >
                <View style={[styles.themeSwatch, item.key === "light" && styles.themeSwatchLight]} />
                <Text style={[styles.memberChipText, active && styles.memberChipTextActive]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>Percent Calc cover</Text>
        <View style={styles.disguisePreview}>
          <View style={styles.fakeIconSmall}>
            <Text style={styles.fakeIconTextSmall}>%</Text>
          </View>
          <View style={styles.flex}>
            <Text style={styles.previewTitle}>Percent Calc</Text>
            <Text style={styles.panelText}>Long-press the display, then enter your vault code.</Text>
          </View>
        </View>
        <Text style={styles.fieldLabel}>Update app PIN</Text>
        <View style={styles.pinUpdateRow}>
          <TextInput
            value={pinDraft}
            onChangeText={(value) => setPinDraft(value.replace(/\D/g, "").slice(0, 6))}
            keyboardType="number-pad"
            secureTextEntry
            placeholder="New PIN"
            placeholderTextColor="#7D8984"
            style={[styles.input, styles.pinUpdateInput]}
          />
          <TextInput
            value={pinConfirm}
            onChangeText={(value) => setPinConfirm(value.replace(/\D/g, "").slice(0, 6))}
            keyboardType="number-pad"
            secureTextEntry
            placeholder="Confirm"
            placeholderTextColor="#7D8984"
            style={[styles.input, styles.pinUpdateInput]}
          />
          <Pressable
            onPress={savePin}
            disabled={!pinDraft || !pinConfirm}
            style={[styles.squareAction, (!pinDraft || !pinConfirm) && styles.buttonDisabled]}
          >
            <Feather name="check" color="#07110D" size={18} />
          </Pressable>
        </View>
        <Text style={styles.panelText}>Current PIN is {appPin.length} digits. Default is 1234 until changed.</Text>
      </View>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>Vault security</Text>
        {["Require app lock before vault", "Hide private media from gallery", "Mask saved usernames", "Auto-lock after inactivity"].map((item) => (
          <View key={item} style={styles.checkRow}>
            <Feather name="check-circle" color="#7AE582" size={18} />
            <Text style={styles.checkText}>{item}</Text>
          </View>
        ))}
      </View>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>API mode</Text>
        <View style={styles.checkRow}>
          <Feather name="wifi-off" color="#7AE582" size={18} />
          <Text style={styles.checkText}>{backendStatus}</Text>
        </View>
        <Text style={styles.fieldLabel}>Dev user ID</Text>
        <View style={styles.orbitSearchRow}>
          <TextInput
            value={devUserDraft}
            onChangeText={(value) => setDevUserDraft(value.replace(/\s/g, "").slice(0, 32))}
            autoCapitalize="none"
            placeholder="me"
            placeholderTextColor="#7D8984"
            style={styles.orbitSearchInput}
          />
          <Pressable onPress={() => setDevUserId(devUserDraft || "me")} style={styles.squareAction}>
            <Feather name="refresh-cw" color="#07110D" size={18} />
          </Pressable>
        </View>
        <Text style={styles.panelText}>Use values like me and friend to simulate two devices against the local backend.</Text>
      </View>
    </ScrollView>
  );
}

function TabBar({ activeTab, onChange, themeMode }) {
  return (
    <View style={[styles.tabBar, themeMode === "light" && styles.tabBarLight]}>
      {tabs.map((tab) => (
        <Pressable
          key={tab.key}
          accessibilityRole="button"
          accessibilityLabel={tab.label}
          onPress={() => onChange(tab.key)}
          style={styles.tabItem}
        >
          <Feather name={tab.icon} color={activeTab === tab.key ? "#7AE582" : themeMode === "light" ? "#64736D" : "#84918D"} size={21} />
          <Text style={[styles.tabText, themeMode === "light" && styles.tabTextLight, activeTab === tab.key && styles.tabTextActive]}>{tab.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [activeTab, setActiveTab] = useState("chats");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [privateMode, setPrivateModeState] = useState(false);
  const [stealthNotifications, setStealthNotificationsState] = useState(true);
  const [readReceipts, setReadReceiptsState] = useState(false);
  const [themeMode, setThemeModeState] = useState("dark");
  const [appPin, setAppPinState] = useState("1234");
  const [devUserId, setDevUserIdState] = useState("me");
  const [locked, setLocked] = useState(false);
  const [selectedChatId, setSelectedChatId] = useState(null);
  const [selectedGroupId, setSelectedGroupId] = useState(null);
  const [profile, setProfileState] = useState(defaultProfile);
  const [connections, setConnections] = useState([]);
  const [requests, setRequests] = useState([]);
  const [chats, setChats] = useState([]);
  const [groups, setGroups] = useState([]);
  const [vaultItems, setVaultItems] = useState([]);
  const [searchResults, setSearchResults] = useState([]);
  const [backendStatus, setBackendStatus] = useState("Connecting to backend...");

  const selectedChat = useMemo(() => chats.find((chat) => chat.id === selectedChatId), [chats, selectedChatId]);
  const selectedGroup = useMemo(() => groups.find((group) => group.id === selectedGroupId), [groups, selectedGroupId]);
  const activeTitle = tabs.find((tab) => tab.key === activeTab)?.label ?? "Chats";

  function openSettings() {
    animateFlow();
    setSettingsOpen(true);
  }

  function closeSettings() {
    animateFlow();
    setSettingsOpen(false);
  }

  function openChat(chatId) {
    animateFlow();
    setSelectedChatId(chatId);
  }

  function closeChat() {
    animateFlow();
    setSelectedChatId(null);
  }

  function openGroup(groupId) {
    animateFlow();
    setSelectedGroupId(groupId);
  }

  function closeGroup() {
    animateFlow();
    setSelectedGroupId(null);
  }

  function changeTab(tab) {
    animateFlow();
    setActiveTab(tab);
  }

  useEffect(() => {
    const timer = setTimeout(() => setShowSplash(false), 1800);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    async function hydrate() {
      const cached = await loadSettings({
        privateMode: false,
        stealthNotifications: true,
        readReceipts: false,
        themeMode: "dark",
        appPin: "1234",
        devUserId: "me",
        profile: defaultProfile,
        connections: [],
        requests: [],
        chats: [],
        groups: [],
        vaultItems: []
      });
      setPrivateModeState(cached.privateMode);
      setStealthNotificationsState(cached.stealthNotifications);
      setReadReceiptsState(Boolean(cached.readReceipts));
      setThemeModeState(cached.themeMode ?? "dark");
      setAppPinState(cached.appPin ?? "1234");
      setDevUserIdState(cached.devUserId ?? "me");
      setApiUserId(cached.devUserId ?? "me");
      setProfileState({ ...defaultProfile, ...(cached.profile ?? {}) });
      setConnections(cached.connections ?? []);
      setRequests(cached.requests ?? []);
      setChats(cached.chats ?? []);
      setGroups(cached.groups ?? []);
      setVaultItems(cached.vaultItems ?? []);

      try {
        await refreshFromBackend(cached);
      } catch (error) {
        setBackendStatus(`Backend offline - using local cache (${error.message})`);
      }
    }

    hydrate();
  }, []);

  async function handleIncomingRealtimeEvent(event) {
    if (event?.type === "group.created" || event?.group) {
      const remoteGroup = event.group ?? event;
      const normalizedGroup = normalizeGroupDetail(remoteGroup, groups.find((group) => group.id === remoteGroup.id));
      const messages = await loadLocalMessages("group", normalizedGroup.id, normalizedGroup.messages ?? []);
      const nextGroup = { ...normalizedGroup, messages };
      setGroups((current) => {
        const exists = current.some((group) => group.id === nextGroup.id);
        const nextGroups = exists
          ? current.map((group) => group.id === nextGroup.id ? { ...nextGroup, messages: group.messages ?? messages } : group)
          : [nextGroup, ...current];
        persist({ groups: nextGroups });
        return nextGroups;
      });
      setBackendStatus("Backend connected - group synced");
      return;
    }

    if (event?.type === "group.message.created" || event?.message?.groupId) {
      const message = event.message;
      if (!message || message.senderUserId === profile.userId) return;
      const localMessage = {
        id: message.id,
        author: message.senderUserId,
        mine: false,
        type: message.type === "SNAP" ? "snap" : "text",
        text: message.body || (message.type === "SNAP" ? "New snap" : "New message"),
        time: nowLabel()
      };
      await appendLocalMessage("group", event.groupId ?? message.groupId, localMessage);
      setGroups((current) => {
        const groupExists = current.some((group) => group.id === (event.groupId ?? message.groupId));
        if (!groupExists) {
          api.getGroup(event.groupId ?? message.groupId)
            .then(async (remoteGroup) => {
              const messages = await loadLocalMessages("group", remoteGroup.id, remoteGroup.messages ?? []);
              setGroups((latest) => [{ ...remoteGroup, messages }, ...latest.filter((group) => group.id !== remoteGroup.id)]);
            })
            .catch((error) => console.log(`[dark-orbit] group hydrate failed: ${error.message}`));
        }
        const nextGroups = current.map((group) =>
          group.id === (event.groupId ?? message.groupId)
            ? { ...group, preview: localMessage.text, messages: [...(group.messages ?? []), localMessage] }
            : group
        );
        persist({ groups: nextGroups });
        return nextGroups;
      });
      setBackendStatus("Backend connected - group message received");
      return;
    }

    const message = event.message;
    if (!message || message.senderId === profile.userId) return;
    const localMessage = {
      id: message.id,
      mine: false,
      type: message.type === "SNAP" ? "snap" : "text",
      text: message.body || (message.type === "SNAP" ? "New snap" : "New message"),
      time: nowLabel()
    };
    await appendLocalMessage("direct", event.chatId, localMessage);
    setChats((current) =>
      current.map((chat) =>
        chat.id === event.chatId
          ? { ...chat, preview: localMessage.text, time: nowLabel(), messages: [...(chat.messages ?? []), localMessage] }
          : chat
      )
    );
  }

  useEffect(() => {
    return subscribeToUserChats(handleIncomingRealtimeEvent);
  }, [profile.userId]);

  useEffect(() => {
    if (!ENABLE_INBOX_POLLING) return undefined;
    let active = true;
    async function pollInbox() {
      try {
        const events = await api.drainChatInbox();
        if (!active || !Array.isArray(events) || events.length === 0) return;
        for (const event of events) {
          await handleIncomingRealtimeEvent(event);
        }
      } catch (error) {
        console.log(`[dark-orbit] inbox poll failed: ${error.message}`);
      }
    }
    const interval = setInterval(pollInbox, 5000);
    pollInbox();
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [profile.userId]);


  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (selectedGroupId) {
        setSelectedGroupId(null);
        return true;
      }
      if (selectedChatId) {
        setSelectedChatId(null);
        return true;
      }
      if (settingsOpen) {
        setSettingsOpen(false);
        return true;
      }
      if (activeTab !== "chats") {
        setActiveTab("chats");
        return true;
      }
      return false;
    });

    return () => subscription.remove();
  }, [activeTab, selectedChatId, selectedGroupId, settingsOpen]);

  function persist(next = {}) {
    saveSettings({
      privateMode,
      stealthNotifications,
      readReceipts,
      themeMode,
      appPin,
      devUserId,
      profile,
      connections,
      requests,
      chats,
      groups,
      vaultItems,
      ...next
    }).catch((error) => console.log(`[dark-orbit] local save failed: ${error.message}`));
  }

  async function withLocalMessages(nextChats, nextGroups) {
    const hydratedChats = await Promise.all(
      nextChats.map(async (chat) => ({
        ...chat,
        messages: await loadLocalMessages("direct", chat.id, chat.messages ?? [])
      }))
    );
    const hydratedGroups = await Promise.all(
      nextGroups.map(async (group) => ({
        ...group,
        messages: await loadLocalMessages("group", group.id, group.messages ?? [])
      }))
    );
    return { hydratedChats, hydratedGroups };
  }

  async function refreshFromBackend(cached = {}) {
    const [remoteProfile, remoteConnections, remoteRequests, remoteChats, remoteGroups, remoteSettings, remoteVaultItems] = await Promise.all([
      api.getMe(),
      api.getConnections(),
      api.getOrbitRequests(),
      api.getChats(cached.chats ?? chats),
      api.getGroups(cached.groups ?? groups),
      api.getSettings(),
      api.getVaultItems()
    ]);
    const { hydratedChats, hydratedGroups } = await withLocalMessages(remoteChats, remoteGroups);

    setProfileState(remoteProfile);
    setConnections(remoteConnections);
    setRequests(remoteRequests);
    setChats(hydratedChats);
    setGroups(hydratedGroups);
    setVaultItems(remoteVaultItems);
    setPrivateModeState(remoteSettings.privateMode);
    setStealthNotificationsState(remoteSettings.stealthNotifications);
    setBackendStatus("Backend connected - live API mode");
    registerPushNotifications().catch((error) => console.log(`[dark-orbit:push] registration failed: ${error.message}`));
    saveSettings({
      privateMode: remoteSettings.privateMode,
      stealthNotifications: remoteSettings.stealthNotifications,
      readReceipts: cached.readReceipts ?? readReceipts,
      themeMode: cached.themeMode ?? themeMode,
      appPin: cached.appPin ?? appPin,
      devUserId: cached.devUserId ?? devUserId,
      profile: remoteProfile,
      connections: remoteConnections,
      requests: remoteRequests,
      chats: hydratedChats,
      groups: hydratedGroups,
      vaultItems: remoteVaultItems
    }).catch((error) => console.log(`[dark-orbit] local save failed: ${error.message}`));
  }

  function setProfile(nextProfile) {
    setProfileState(nextProfile);
    persist({ profile: nextProfile });
    api.updateMe(nextProfile)
      .then((saved) => {
        setProfileState(saved);
        persist({ profile: saved });
        setBackendStatus("Backend connected - profile synced");
      })
      .catch((error) => setBackendStatus(`Profile sync failed - local copy kept (${error.message})`));
  }

  function setPrivateMode(value) {
    setPrivateModeState(value);
    persist({ privateMode: value });
    if (value) setLocked(true);
    api.savePrivacySettings({
      disguiseApp: value,
      stealthNotifications,
      percentCalculatorCover: true,
      hideMediaFromGallery: true,
      maskSavedUsernames: true,
      coverAppName: "Calculator",
      coverUnlockGesture: "LONG_PRESS_DISPLAY",
      vaultAutoLockSeconds: 60
    }).catch((error) => setBackendStatus(`Privacy sync failed (${error.message})`));
  }

  function setStealthNotifications(value) {
    setStealthNotificationsState(value);
    persist({ stealthNotifications: value });
    api.savePrivacySettings({
      disguiseApp: privateMode,
      stealthNotifications: value,
      percentCalculatorCover: true,
      hideMediaFromGallery: true,
      maskSavedUsernames: true,
      coverAppName: "Calculator",
      coverUnlockGesture: "LONG_PRESS_DISPLAY",
      vaultAutoLockSeconds: 60
    }).catch((error) => setBackendStatus(`Privacy sync failed (${error.message})`));
  }

  function setReadReceipts(value) {
    setReadReceiptsState(value);
    persist({ readReceipts: value });
  }

  function setThemeMode(value) {
    animateFlow();
    setThemeModeState(value);
    persist({ themeMode: value });
  }

  function setAppPin(value) {
    setAppPinState(value);
    persist({ appPin: value });
    api.updatePin(pseudoHash(value), `mobile-${value.length}`)
      .then(() => setBackendStatus("Backend connected - PIN verifier synced"))
      .catch((error) => setBackendStatus(`PIN sync failed - local PIN kept (${error.message})`));
  }

  async function setDevUserId(value) {
    const nextUserId = value.replace(/\s/g, "").slice(0, 32);
    setDevUserIdState(nextUserId);
    setApiUserId(nextUserId || "me");
    persist({ devUserId: nextUserId || "me" });
    try {
      await refreshFromBackend({ appPin, devUserId: nextUserId || "me", chats: [], groups: [] });
      setBackendStatus(`Backend connected - acting as ${nextUserId || "me"}`);
    } catch (error) {
      setBackendStatus(`Identity switched locally, backend refresh failed (${error.message})`);
    }
  }

  async function searchProfiles(query) {
    try {
      const results = await api.searchProfiles(query);
      setSearchResults(results.filter((item) => item.userId !== profile.userId));
      setBackendStatus("Backend connected - search live");
    } catch (error) {
      const results = await dummyApi.searchProfiles(query);
      setSearchResults(results.filter((item) => item.userId !== profile.userId));
      setBackendStatus(`Search fallback active (${error.message})`);
    }
  }

  async function sendConnectionRequest(targetProfile) {
    try {
      const request = await api.sendOrbitRequest(targetProfile.orbitId);
      const nextRequests = [request, ...requests.filter((item) => item.profile.userId !== targetProfile.userId)];
      setRequests(nextRequests);
      persist({ requests: nextRequests });
      setBackendStatus("Backend connected - request sent");
      Alert.alert("Request sent", `${targetProfile.displayName} will appear in chats after accepting.`);
    } catch (error) {
      Alert.alert("Request failed", error.message);
      setBackendStatus(`Request failed (${error.message})`);
    }
  }

  async function acceptRequest(requestId) {
    const request = requests.find((item) => item.id === requestId);
    if (!request) return;
    try {
      await api.acceptOrbitRequest(requestId);
      await refreshFromBackend({ appPin, chats, groups });
      setBackendStatus("Backend connected - request accepted");
    } catch (error) {
      Alert.alert("Accept failed", error.message);
      setBackendStatus(`Accept failed (${error.message})`);
    }
  }

  async function declineRequest(requestId) {
    try {
      await api.declineOrbitRequest(requestId);
      const nextRequests = requests.map((item) => item.id === requestId ? { ...item, status: "DECLINED" } : item);
      setRequests(nextRequests);
      persist({ requests: nextRequests });
      setBackendStatus("Backend connected - request declined");
    } catch (error) {
      Alert.alert("Decline failed", error.message);
      setBackendStatus(`Decline failed (${error.message})`);
    }
  }

  async function sendMessage(chatId, text) {
    const localMessage = { id: createId("msg"), mine: true, text, time: nowLabel(), status: "sent" };
    await appendLocalMessage("direct", chatId, localMessage);
    const nextChats = chats.map((chat) =>
      chat.id === chatId
        ? {
            ...chat,
            preview: text,
            time: nowLabel(),
            unread: 0,
            messages: [...(chat.messages ?? []), localMessage]
          }
        : chat
    );
    setChats(nextChats);
    persist({ chats: nextChats });
    try {
      await api.sendChatMessage(chatId, { type: "TEXT", body: text, mediaId: null });
      await markDirectDelivered(chatId, localMessage.id);
      setBackendStatus("Backend connected - message relayed");
    } catch (error) {
      setBackendStatus(`Message saved locally, relay failed (${error.message})`);
    }
  }

  async function sendSnap(chatId) {
    const localMessage = { id: createId("snap"), mine: true, type: "snap", text: "View-once snap", time: nowLabel(), status: "sent" };
    await appendLocalMessage("direct", chatId, localMessage);
    const nextChats = chats.map((chat) =>
      chat.id === chatId
        ? {
            ...chat,
            preview: "Sent a view-once snap",
            time: nowLabel(),
            messages: [...(chat.messages ?? []), localMessage]
          }
        : chat
    );
    setChats(nextChats);
    persist({ chats: nextChats });
    try {
      await api.sendChatMessage(chatId, { type: "SNAP", body: "View-once snap", mediaId: null });
      await markDirectDelivered(chatId, localMessage.id);
      setBackendStatus("Backend connected - snap relayed");
    } catch (error) {
      setBackendStatus(`Snap saved locally, relay failed (${error.message})`);
    }
  }

  async function sendVoice(chatId) {
    const localMessage = { id: createId("voice"), mine: true, type: "voice", text: "Voice note", time: nowLabel(), status: "sent" };
    await appendLocalMessage("direct", chatId, localMessage);
    const nextChats = chats.map((chat) =>
      chat.id === chatId
        ? { ...chat, preview: "Voice note", time: nowLabel(), messages: [...(chat.messages ?? []), localMessage] }
        : chat
    );
    setChats(nextChats);
    persist({ chats: nextChats });
    try {
      await api.sendChatMessage(chatId, { type: "TEXT", body: "Voice note", mediaId: null });
      await markDirectDelivered(chatId, localMessage.id);
      setBackendStatus("Backend connected - voice note relayed");
    } catch (error) {
      setBackendStatus(`Voice note saved locally, relay failed (${error.message})`);
    }
  }

  async function markDirectDelivered(chatId, messageId) {
    await updateLocalMessage("direct", chatId, messageId, { status: "delivered" });
    setChats((current) => {
      const nextChats = current.map((chat) =>
        chat.id === chatId
          ? { ...chat, messages: (chat.messages ?? []).map((message) => message.id === messageId ? { ...message, status: "delivered" } : message) }
          : chat
      );
      persist({ chats: nextChats });
      return nextChats;
    });
  }

  async function createGroup(name, memberIds) {
    try {
      const group = await api.createGroup(name, memberIds);
      const systemMessage = { id: createId("system"), author: "Dark Orbit", mine: false, text: "Private group created.", time: nowLabel() };
      const nextGroup = { ...group, messages: [systemMessage] };
      const nextGroups = [nextGroup, ...groups];
      setGroups(nextGroups);
      persist({ groups: nextGroups });
      setBackendStatus("Backend connected - group created");
    } catch (error) {
      Alert.alert("Group failed", error.message);
      setBackendStatus(`Group create failed (${error.message})`);
    }
  }

  async function sendGroupMessage(groupId, text) {
    const message = { id: createId("gmsg"), author: "You", mine: true, text, time: nowLabel(), status: "sent" };
    await appendLocalMessage("group", groupId, message);
    const nextGroups = groups.map((group) =>
      group.id === groupId
        ? { ...group, preview: text, messages: [...(group.messages ?? []), message] }
        : group
    );
    setGroups(nextGroups);
    persist({ groups: nextGroups });
    try {
      await api.sendGroupMessage(groupId, { type: "TEXT", body: text, mediaId: null });
      await markGroupDelivered(groupId, message.id);
      setBackendStatus("Backend connected - group message relayed");
    } catch (error) {
      setBackendStatus(`Group message saved locally, relay failed (${error.message})`);
    }
  }

  async function sendGroupSnap(groupId) {
    const message = { id: createId("gsnap"), author: "You", mine: true, type: "snap", text: "View-once snap", time: nowLabel(), status: "sent" };
    await appendLocalMessage("group", groupId, message);
    const nextGroups = groups.map((group) =>
      group.id === groupId ? { ...group, preview: "Sent a view-once snap", messages: [...(group.messages ?? []), message] } : group
    );
    setGroups(nextGroups);
    persist({ groups: nextGroups });
    try {
      await api.sendGroupMessage(groupId, { type: "SNAP", body: "View-once snap", mediaId: null });
      await markGroupDelivered(groupId, message.id);
      setBackendStatus("Backend connected - group snap relayed");
    } catch (error) {
      setBackendStatus(`Group snap saved locally, relay failed (${error.message})`);
    }
  }

  async function sendGroupVoice(groupId) {
    const message = { id: createId("gvoice"), author: "You", mine: true, type: "voice", text: "Voice note", time: nowLabel(), status: "sent" };
    await appendLocalMessage("group", groupId, message);
    const nextGroups = groups.map((group) =>
      group.id === groupId ? { ...group, preview: "Voice note", messages: [...(group.messages ?? []), message] } : group
    );
    setGroups(nextGroups);
    persist({ groups: nextGroups });
    try {
      await api.sendGroupMessage(groupId, { type: "TEXT", body: "Voice note", mediaId: null });
      await markGroupDelivered(groupId, message.id);
      setBackendStatus("Backend connected - group voice relayed");
    } catch (error) {
      setBackendStatus(`Group voice saved locally, relay failed (${error.message})`);
    }
  }

  async function markGroupDelivered(groupId, messageId) {
    await updateLocalMessage("group", groupId, messageId, { status: "delivered" });
    setGroups((current) => {
      const nextGroups = current.map((group) =>
        group.id === groupId
          ? { ...group, messages: (group.messages ?? []).map((message) => message.id === messageId ? { ...message, status: "delivered" } : message) }
          : group
      );
      persist({ groups: nextGroups });
      return nextGroups;
    });
  }

  async function createVaultItem(category, title) {
    try {
      const item = await api.createVaultItem({
        category,
        title,
        username: category === "PASSWORDS" ? "masked-user" : null,
        mediaId: null,
        clientEncryptedPayload: pseudoHash(`${category}:${title}:${Date.now()}`)
      });
      const nextVaultItems = [item, ...vaultItems];
      setVaultItems(nextVaultItems);
      persist({ vaultItems: nextVaultItems });
      setBackendStatus("Backend connected - vault item synced");
    } catch (error) {
      Alert.alert("Vault failed", error.message);
      setBackendStatus(`Vault sync failed (${error.message})`);
    }
  }

  if (showSplash) {
    return <SplashScreen onDone={() => setShowSplash(false)} />;
  }

  if (privateMode && locked) {
    return <PrivacyGate appPin={appPin} onUnlock={() => setLocked(false)} />;
  }

  return (
    <SafeAreaView style={[styles.safe, themeMode === "light" && styles.safeLight]}>
      <ExpoStatusBar style={themeMode === "light" ? "dark" : "light"} />
      <LinearGradient colors={themeMode === "light" ? ["#F7FAF8", "#EDF3F0"] : ["#07110D", "#0A0F0D"]} style={[styles.screen, themeMode === "light" && styles.screenLight]}>
        <AppHeader
          title={settingsOpen ? "Settings" : selectedGroup ? selectedGroup.name : selectedChat ? selectedChat.peer.displayName : activeTitle}
          subtitle={
            settingsOpen
              ? "app controls"
              : selectedGroup
              ? `${selectedGroup.members.length} members`
              : selectedChat
                ? selectedChat.peer.orbitId
                : "private inner orbit"
          }
          selectedChat={selectedChat}
          selectedGroup={selectedGroup}
          onBack={settingsOpen ? closeSettings : selectedGroup ? closeGroup : selectedChat ? closeChat : null}
          onHeaderSnap={selectedChat ? () => sendSnap(selectedChat.id) : null}
          onSettings={openSettings}
          themeMode={themeMode}
        />

        <View style={styles.body}>
          {settingsOpen ? (
            <SettingsScreen
              privateMode={privateMode}
              setPrivateMode={setPrivateMode}
              stealthNotifications={stealthNotifications}
              setStealthNotifications={setStealthNotifications}
              readReceipts={readReceipts}
              setReadReceipts={setReadReceipts}
              themeMode={themeMode}
              setThemeMode={setThemeMode}
              appPin={appPin}
              setAppPin={setAppPin}
              devUserId={devUserId}
              setDevUserId={setDevUserId}
              backendStatus={backendStatus}
              onClose={closeSettings}
            />
          ) : selectedGroup ? (
            <GroupThread group={selectedGroup} onSend={sendGroupMessage} onSendSnap={sendGroupSnap} onSendVoice={sendGroupVoice} readReceipts={readReceipts} themeMode={themeMode} />
          ) : selectedChat ? (
            <ChatThread chat={selectedChat} onSend={sendMessage} onSendSnap={sendSnap} onSendVoice={sendVoice} readReceipts={readReceipts} themeMode={themeMode} />
          ) : (
            <>
              {activeTab === "chats" ? (
                <ChatInbox
                  chats={chats}
                  requests={requests}
                  searchResults={searchResults}
                  connections={connections}
                  onSearchProfiles={searchProfiles}
                  onSendRequest={sendConnectionRequest}
                  onAcceptRequest={acceptRequest}
                  onDeclineRequest={declineRequest}
                  onSelect={openChat}
                />
              ) : null}
              {activeTab === "groups" ? (
                <GroupsScreen
                  groups={groups}
                  connections={connections}
                  onCreateGroup={createGroup}
                  onSelectGroup={openGroup}
                />
              ) : null}
              {activeTab === "vault" ? <VaultScreen vaultItems={vaultItems} onCreateVaultItem={createVaultItem} /> : null}
              {activeTab === "profile" ? (
                <ProfileScreen
                  profile={profile}
                  setProfile={setProfile}
                />
              ) : null}
            </>
          )}
        </View>

        {!settingsOpen && !selectedChat && !selectedGroup ? <TabBar activeTab={activeTab} onChange={changeTab} themeMode={themeMode} /> : null}
      </LinearGradient>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#07110D"
  },
  safeLight: {
    backgroundColor: "#F7FAF8"
  },
  screen: {
    flex: 1,
    paddingHorizontal: 14,
    paddingTop: androidTopInset + 10
  },
  screenLight: {
    backgroundColor: "#F7FAF8"
  },
  splashScreen: {
    flex: 1,
    justifyContent: "space-between",
    paddingHorizontal: 22,
    paddingBottom: 34,
    paddingTop: androidTopInset + 48
  },
  splashMark: {
    alignItems: "center",
    marginTop: 18
  },
  splashRingOuter: {
    alignItems: "center",
    borderColor: "#2DFF97",
    borderRadius: 82,
    borderWidth: 1,
    height: 164,
    justifyContent: "center",
    width: 164
  },
  splashRingMid: {
    alignItems: "center",
    backgroundColor: "#163523",
    borderRadius: 62,
    height: 124,
    justifyContent: "center",
    width: 124
  },
  splashRingInner: {
    alignItems: "center",
    backgroundColor: "#7AE582",
    borderRadius: 42,
    height: 84,
    justifyContent: "center",
    width: 84
  },
  splashCopy: {
    gap: 12
  },
  splashEyebrow: {
    color: "#7AE582",
    fontSize: 13,
    fontWeight: "900",
    textTransform: "uppercase"
  },
  splashTitle: {
    color: "#F5F7F6",
    fontSize: 43,
    fontWeight: "900",
    letterSpacing: 0,
    lineHeight: 47
  },
  splashText: {
    color: "#C7D5D0",
    fontSize: 16,
    lineHeight: 23
  },
  splashBadges: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  splashBadge: {
    backgroundColor: "#17231F",
    borderColor: "#2B4038",
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 8
  },
  splashBadgeText: {
    color: "#D7E6E0",
    fontSize: 12,
    fontWeight: "900"
  },
  splashButton: {
    alignItems: "center",
    backgroundColor: "#7AE582",
    borderRadius: 8,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 54
  },
  splashButtonText: {
    color: "#07110D",
    fontSize: 16,
    fontWeight: "900"
  },
  appHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 60,
    paddingBottom: 8
  },
  headerLeft: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: 10
  },
  headerCopy: {
    flex: 1
  },
  headerTitle: {
    color: "#F5F7F6",
    fontSize: 25,
    fontWeight: "900",
    letterSpacing: 0
  },
  headerTitleLight: {
    color: "#17201C"
  },
  headerSubtitle: {
    color: "#8EA09A",
    fontSize: 12,
    fontWeight: "700",
    marginTop: 2,
    textTransform: "uppercase"
  },
  headerSubtitleLight: {
    color: "#64736D"
  },
  headerActions: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6
  },
  headerAction: {
    alignItems: "center",
    borderRadius: 8,
    height: 40,
    justifyContent: "center",
    width: 40
  },
  body: {
    flex: 1
  },
  flex: {
    flex: 1
  },
  listContent: {
    gap: 10,
    paddingBottom: 96
  },
  searchBar: {
    alignItems: "center",
    backgroundColor: "#16231E",
    borderRadius: 8,
    flexDirection: "row",
    gap: 10,
    minHeight: 46,
    paddingHorizontal: 14
  },
  searchInput: {
    color: "#F5F7F6",
    flex: 1,
    fontSize: 15
  },
  pullTrayWrap: {
    backgroundColor: "#0A0F0D",
    borderColor: "#1D2B26",
    borderRadius: 8,
    borderWidth: 1,
    overflow: "hidden"
  },
  pullHandle: {
    alignItems: "center",
    minHeight: 42,
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  pullHandleBar: {
    backgroundColor: "#31413B",
    borderRadius: 3,
    height: 4,
    width: 42
  },
  pullHandleCopy: {
    alignItems: "center",
    flexDirection: "row",
    gap: 5,
    marginTop: 6
  },
  pullHandleText: {
    color: "#8EA09A",
    fontSize: 12,
    fontWeight: "900"
  },
  pullTray: {
    gap: 10,
    padding: 10,
    paddingTop: 0
  },
  collapseTrayButton: {
    alignItems: "center",
    alignSelf: "center",
    flexDirection: "row",
    gap: 4,
    minHeight: 32,
    paddingHorizontal: 10
  },
  collapseTrayText: {
    color: "#84918D",
    fontSize: 12,
    fontWeight: "800"
  },
  heroPanel: {
    backgroundColor: "#10261B",
    borderColor: "#1B4E33",
    borderRadius: 8,
    borderWidth: 1,
    padding: 16
  },
  addConnectionBar: {
    alignItems: "center",
    backgroundColor: "#111C18",
    borderColor: "#25342F",
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    minHeight: 54,
    padding: 7
  },
  panel: {
    backgroundColor: "#111C18",
    borderColor: "#25342F",
    borderRadius: 8,
    borderWidth: 1,
    padding: 16
  },
  panelTitle: {
    color: "#F5F7F6",
    fontSize: 16,
    fontWeight: "900"
  },
  panelText: {
    color: "#9DA9A5",
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4
  },
  orbitIdText: {
    color: "#7AE582",
    fontSize: 20,
    fontWeight: "900",
    marginTop: 4
  },
  orbitSearchRow: {
    alignItems: "center",
    backgroundColor: "#0C1512",
    borderColor: "#25342F",
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
    padding: 7
  },
  orbitSearchInput: {
    color: "#F5F7F6",
    flex: 1,
    fontSize: 15,
    paddingHorizontal: 8
  },
  squareAction: {
    alignItems: "center",
    backgroundColor: "#7AE582",
    borderRadius: 8,
    height: 40,
    justifyContent: "center",
    width: 44
  },
  shareButton: {
    alignItems: "center",
    backgroundColor: "#7AE582",
    borderRadius: 8,
    height: 42,
    justifyContent: "center",
    width: 42
  },
  rowBetween: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    justifyContent: "space-between"
  },
  connectionCard: {
    alignItems: "center",
    borderTopColor: "#25342F",
    borderTopWidth: 1,
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
    paddingTop: 12
  },
  primaryTinyButton: {
    alignItems: "center",
    backgroundColor: "#7AE582",
    borderRadius: 8,
    justifyContent: "center",
    minHeight: 36,
    paddingHorizontal: 12
  },
  primaryTinyText: {
    color: "#07110D",
    fontSize: 12,
    fontWeight: "900"
  },
  requestRow: {
    alignItems: "center",
    borderTopColor: "#25342F",
    borderTopWidth: 1,
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
    paddingTop: 10
  },
  acceptButton: {
    alignItems: "center",
    backgroundColor: "#7AE582",
    borderRadius: 8,
    height: 36,
    justifyContent: "center",
    width: 36
  },
  declineButton: {
    alignItems: "center",
    backgroundColor: "#26302C",
    borderRadius: 8,
    height: 36,
    justifyContent: "center",
    width: 36
  },
  requestsPanel: {
    backgroundColor: "#111C18",
    borderColor: "#25342F",
    borderRadius: 8,
    borderWidth: 1,
    padding: 14
  },
  requestTotal: {
    color: "#84918D",
    fontSize: 12,
    fontWeight: "900"
  },
  requestTabs: {
    backgroundColor: "#0C1512",
    borderColor: "#25342F",
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    marginTop: 12,
    padding: 4
  },
  requestTab: {
    alignItems: "center",
    borderRadius: 8,
    flex: 1,
    justifyContent: "center",
    minHeight: 34
  },
  requestTabActive: {
    backgroundColor: "#7AE582"
  },
  requestTabText: {
    color: "#9DA9A5",
    fontSize: 12,
    fontWeight: "900"
  },
  requestTabTextActive: {
    color: "#07110D"
  },
  pendingBadge: {
    alignItems: "center",
    backgroundColor: "#1B2B25",
    borderColor: "#2B4038",
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 32,
    paddingHorizontal: 10
  },
  pendingBadgeText: {
    color: "#7AE582",
    fontSize: 12,
    fontWeight: "900"
  },
  checkRow: {
    alignItems: "center",
    borderTopColor: "#25342F",
    borderTopWidth: 1,
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
    paddingTop: 12
  },
  checkText: {
    color: "#BCC7C3",
    flex: 1,
    fontSize: 14,
    fontWeight: "700"
  },
  listLabel: {
    color: "#84918D",
    fontSize: 12,
    fontWeight: "900",
    marginTop: 10,
    textTransform: "uppercase"
  },
  emptyState: {
    alignItems: "center",
    backgroundColor: "#111C18",
    borderColor: "#25342F",
    borderRadius: 8,
    borderWidth: 1,
    gap: 8,
    padding: 22
  },
  emptyInline: {
    borderTopColor: "#25342F",
    borderTopWidth: 1,
    marginTop: 12,
    paddingTop: 12
  },
  emptyTitle: {
    color: "#F5F7F6",
    fontSize: 17,
    fontWeight: "900",
    textAlign: "center"
  },
  emptyText: {
    color: "#9DA9A5",
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center"
  },
  chatRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    minHeight: 70,
    paddingVertical: 6
  },
  chatRowBody: {
    borderBottomColor: "#17231F",
    borderBottomWidth: 1,
    flex: 1,
    gap: 6,
    minHeight: 62,
    paddingBottom: 10
  },
  nameRow: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: 5
  },
  chatName: {
    color: "#F5F7F6",
    fontSize: 16,
    fontWeight: "900"
  },
  chatTime: {
    color: "#84918D",
    fontSize: 12,
    fontWeight: "700"
  },
  chatTimeUnread: {
    color: "#7AE582"
  },
  previewText: {
    color: "#9DA9A5",
    flex: 1,
    fontSize: 13,
    lineHeight: 18
  },
  unreadBadge: {
    alignItems: "center",
    backgroundColor: "#7AE582",
    borderRadius: 10,
    height: 20,
    justifyContent: "center",
    minWidth: 20,
    paddingHorizontal: 6
  },
  unreadText: {
    color: "#07110D",
    fontSize: 11,
    fontWeight: "900"
  },
  avatar: {
    alignItems: "center",
    justifyContent: "center"
  },
  avatarText: {
    color: "#07110D",
    fontWeight: "900"
  },
  threadScreen: {
    flex: 1,
    gap: 8
  },
  threadScreenLight: {
    backgroundColor: "transparent"
  },
  threadContent: {
    gap: 8,
    flexGrow: 1,
    paddingBottom: 12,
    paddingTop: 8
  },
  dayPill: {
    alignSelf: "center",
    backgroundColor: "#16231E",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6
  },
  dayPillText: {
    color: "#BCC7C3",
    fontSize: 12,
    fontWeight: "800"
  },
  threadNotice: {
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: "#10261B",
    borderRadius: 8,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7
  },
  threadNoticeText: {
    color: "#CBE8D6",
    fontSize: 12,
    fontWeight: "700"
  },
  bubble: {
    borderRadius: 8,
    maxWidth: "82%",
    padding: 10
  },
  bubbleMine: {
    alignSelf: "flex-end",
    backgroundColor: "#7AE582"
  },
  bubbleTheirs: {
    alignSelf: "flex-start",
    backgroundColor: "#17231F"
  },
  bubbleSystem: {
    alignSelf: "center",
    backgroundColor: "#10261B",
    maxWidth: "92%"
  },
  bubbleText: {
    color: "#F5F7F6",
    fontSize: 15,
    lineHeight: 20
  },
  bubbleTextMine: {
    color: "#07110D"
  },
  systemText: {
    color: "#CBE8D6",
    fontSize: 13,
    textAlign: "center"
  },
  bubbleMeta: {
    alignSelf: "flex-end",
    color: "#93A09B",
    fontSize: 10,
    fontWeight: "700",
    marginTop: 4
  },
  bubbleMetaMine: {
    color: "#214130"
  },
  messageMetaRow: {
    alignItems: "center",
    alignSelf: "flex-end",
    flexDirection: "row",
    gap: 3,
    marginTop: 4
  },
  tickWrap: {
    alignItems: "center",
    flexDirection: "row",
    marginLeft: 2,
    width: 18
  },
  tickSecond: {
    marginLeft: -8
  },
  snapBubblePreview: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8
  },
  snapBubbleText: {
    color: "#F5F7F6",
    fontSize: 15,
    fontWeight: "900"
  },
  composer: {
    alignItems: "center",
    backgroundColor: "#111C18",
    borderColor: "#25342F",
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    minHeight: 56,
    padding: 7,
    marginBottom: 10
  },
  composerLight: {
    backgroundColor: "#FFFFFF",
    borderColor: "#D7E2DD"
  },
  composerIcon: {
    alignItems: "center",
    borderRadius: 8,
    height: 40,
    justifyContent: "center",
    width: 38
  },
  snapComposerButton: {
    alignItems: "center",
    backgroundColor: "#7AE582",
    borderRadius: 8,
    height: 40,
    justifyContent: "center",
    width: 40
  },
  composerInput: {
    color: "#F5F7F6",
    flex: 1,
    fontSize: 15
  },
  composerInputLight: {
    color: "#17201C"
  },
  sendButton: {
    alignItems: "center",
    backgroundColor: "#7AE582",
    borderRadius: 8,
    height: 42,
    justifyContent: "center",
    width: 42
  },
  groupIcon: {
    alignItems: "center",
    borderRadius: 21,
    height: 42,
    justifyContent: "center",
    width: 42
  },
  groupIconLarge: {
    alignItems: "center",
    borderRadius: 8,
    height: 54,
    justifyContent: "center",
    width: 54
  },
  memberPicker: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12
  },
  memberChip: {
    backgroundColor: "#17231F",
    borderColor: "#2B4038",
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 8
  },
  memberChipActive: {
    backgroundColor: "#7AE582",
    borderColor: "#7AE582"
  },
  memberChipText: {
    color: "#D7E6E0",
    fontSize: 12,
    fontWeight: "900"
  },
  memberChipTextActive: {
    color: "#07110D"
  },
  themePicker: {
    flexDirection: "row",
    gap: 10,
    marginTop: 12
  },
  themeOption: {
    alignItems: "center",
    backgroundColor: "#17231F",
    borderColor: "#2B4038",
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    flexDirection: "row",
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 12
  },
  themeOptionActive: {
    backgroundColor: "#7AE582",
    borderColor: "#7AE582"
  },
  themeSwatch: {
    backgroundColor: "#07110D",
    borderColor: "#7AE582",
    borderRadius: 8,
    borderWidth: 1,
    height: 22,
    width: 22
  },
  themeSwatchLight: {
    backgroundColor: "#F7FAF8",
    borderColor: "#9CAAA4"
  },
  vaultHero: {
    alignItems: "center",
    backgroundColor: "#111C18",
    borderColor: "#25342F",
    borderRadius: 8,
    borderWidth: 1,
    padding: 18
  },
  vaultOrb: {
    alignItems: "center",
    borderRadius: 8,
    height: 70,
    justifyContent: "center",
    width: 70
  },
  vaultTitle: {
    color: "#F5F7F6",
    fontSize: 28,
    fontWeight: "900",
    letterSpacing: 0,
    marginTop: 12
  },
  vaultText: {
    color: "#BCC7C3",
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
    textAlign: "center"
  },
  vaultItem: {
    alignItems: "center",
    backgroundColor: "#111C18",
    borderColor: "#25342F",
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    padding: 14
  },
  vaultItemIcon: {
    alignItems: "center",
    backgroundColor: "#7AE582",
    borderRadius: 8,
    height: 46,
    justifyContent: "center",
    width: 46
  },
  profileHero: {
    alignItems: "center",
    backgroundColor: "#10261B",
    borderColor: "#1B4E33",
    borderRadius: 8,
    borderWidth: 1,
    padding: 18
  },
  settingsHeaderPanel: {
    backgroundColor: "#10261B",
    borderColor: "#1B4E33",
    borderRadius: 8,
    borderWidth: 1,
    padding: 16
  },
  fieldLabel: {
    color: "#84918D",
    fontSize: 12,
    fontWeight: "900",
    marginBottom: 6,
    marginTop: 14,
    textTransform: "uppercase"
  },
  input: {
    backgroundColor: "#0C1512",
    borderColor: "#25342F",
    borderRadius: 8,
    borderWidth: 1,
    color: "#F5F7F6",
    fontSize: 15,
    minHeight: 46,
    paddingHorizontal: 12
  },
  bioInput: {
    minHeight: 84,
    paddingTop: 12,
    textAlignVertical: "top"
  },
  pictureGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 12
  },
  pictureTile: {
    alignItems: "center",
    aspectRatio: 1,
    borderRadius: 8,
    justifyContent: "center",
    padding: 8,
    width: "30.6%"
  },
  pictureText: {
    color: "#07110D",
    fontSize: 11,
    fontWeight: "900",
    marginTop: 6,
    textAlign: "center"
  },
  settingRowInline: {
    alignItems: "center",
    borderTopColor: "#25342F",
    borderTopWidth: 1,
    flexDirection: "row",
    gap: 14,
    justifyContent: "space-between",
    marginTop: 12,
    paddingTop: 12
  },
  pinUpdateRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
    marginTop: 8
  },
  pinUpdateInput: {
    flex: 1,
    minHeight: 44
  },
  disguisePreview: {
    alignItems: "center",
    backgroundColor: "#101014",
    borderColor: "#2A3030",
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    marginTop: 12,
    padding: 14
  },
  fakeIconSmall: {
    alignItems: "center",
    backgroundColor: "#25242A",
    borderRadius: 8,
    height: 48,
    justifyContent: "center",
    width: 48
  },
  fakeIconTextSmall: {
    color: "#F2F2F4",
    fontSize: 24,
    fontWeight: "900"
  },
  previewTitle: {
    color: "#F5F7F6",
    fontSize: 16,
    fontWeight: "900"
  },
  tabBar: {
    alignItems: "center",
    backgroundColor: "#0D1713",
    borderColor: "#22312C",
    borderRadius: 8,
    borderWidth: 1,
    bottom: 14,
    flexDirection: "row",
    justifyContent: "space-around",
    left: 14,
    minHeight: 62,
    paddingHorizontal: 8,
    position: "absolute",
    right: 14
  },
  tabBarLight: {
    backgroundColor: "#FFFFFF",
    borderColor: "#D7E2DD"
  },
  tabItem: {
    alignItems: "center",
    borderRadius: 8,
    gap: 4,
    height: 50,
    justifyContent: "center",
    minWidth: 64,
    paddingHorizontal: 6
  },
  tabText: {
    color: "#84918D",
    fontSize: 11,
    fontWeight: "800"
  },
  tabTextLight: {
    color: "#64736D"
  },
  tabTextActive: {
    color: "#7AE582"
  },
  primaryButton: {
    alignItems: "center",
    backgroundColor: "#7AE582",
    borderRadius: 8,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    marginTop: 14,
    minHeight: 48,
    paddingHorizontal: 16
  },
  primaryButtonText: {
    color: "#07110D",
    fontSize: 15,
    fontWeight: "900"
  },
  buttonDisabled: {
    opacity: 0.45
  },
  fakeHeader: {
    alignItems: "center",
    paddingTop: 52
  },
  fakeIcon: {
    alignItems: "center",
    backgroundColor: "#25242A",
    borderRadius: 8,
    height: 74,
    justifyContent: "center",
    width: 74
  },
  fakeIconText: {
    color: "#F2F2F4",
    fontSize: 42,
    fontWeight: "900"
  },
  fakeName: {
    color: "#F2F2F4",
    fontSize: 20,
    fontWeight: "800",
    marginTop: 14
  },
  calculator: {
    flex: 1,
    justifyContent: "center",
    paddingBottom: 46
  },
  calcLabel: {
    color: "#8C8994",
    fontSize: 13,
    fontWeight: "800",
    marginBottom: 8,
    textTransform: "uppercase"
  },
  calcDisplay: {
    backgroundColor: "#0D0D11",
    borderColor: "#2E2D34",
    borderRadius: 8,
    borderWidth: 1,
    color: "#FFFFFF",
    fontSize: 54,
    fontWeight: "300",
    overflow: "hidden",
    padding: 18,
    textAlign: "right"
  },
  calcDisplayArmed: {
    color: "#7AE582",
    fontSize: 34,
    fontWeight: "900"
  },
  keypad: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 18
  },
  key: {
    alignItems: "center",
    backgroundColor: "#202027",
    borderRadius: 8,
    height: 62,
    justifyContent: "center"
  },
  calcKey: {
    width: "22.7%"
  },
  pinKey: {
    width: "30.9%"
  },
  enterKey: {
    backgroundColor: "#7AE582"
  },
  keyText: {
    color: "#F2F2F4",
    fontSize: 24,
    fontWeight: "700"
  },
  keyTextSmall: {
    fontSize: 14
  },
  enterKeyText: {
    color: "#07110D",
    fontSize: 16,
    fontWeight: "900"
  },
  pinPadWrap: {
    marginTop: 18
  },
  pinDots: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    justifyContent: "center"
  },
  pinDot: {
    backgroundColor: "#313039",
    borderRadius: 7,
    height: 14,
    width: 14
  },
  pinDotActive: {
    backgroundColor: "#7AE582"
  },
  unlockPanel: {
    marginTop: 18
  }
});
