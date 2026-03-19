// ============================================
//  Flow IA — Frontend com Sistema de Sessões
// ============================================

const BASE_URL = "http://localhost:3000";

let currentSessionId = null;

// Elementos
const chatMessages = document.getElementById("chatMessages");
const userInput = document.getElementById("userInput");
const sendBtn = document.getElementById("sendBtn");
const btnNewChat = document.getElementById("btnNewChat");
const sessionsList = document.getElementById("sessionsList");

// ============================================
//  UI HELPERS
// ============================================

function getTime(isoString) {
  const date = isoString ? new Date(isoString) : new Date();
  return date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function getDateLabel(isoString) {
  const date = new Date(isoString);
  const today = new Date();
  const diff = Math.floor((today - date) / 86400000);
  if (diff === 0) return "Hoje";
  if (diff === 1) return "Ontem";
  return date.toLocaleDateString("pt-BR");
}

function addMessage(text, isUser = false, timestamp = null) {
  const message = document.createElement("div");
  message.classList.add("message", isUser ? "user-msg" : "bot-msg");

  const avatar = document.createElement("div");
  avatar.classList.add("avatar");
  avatar.textContent = isUser ? "V" : "F";

  const bubble = document.createElement("div");
  bubble.classList.add("msg-bubble");

  const p = document.createElement("p");
  p.textContent = text;

  const time = document.createElement("span");
  time.classList.add("msg-time");
  time.textContent = getTime(timestamp);

  bubble.appendChild(p);
  bubble.appendChild(time);
  message.appendChild(avatar);
  message.appendChild(bubble);
  chatMessages.appendChild(message);
  scrollToBottom();
}

function addTypingIndicator() {
  const message = document.createElement("div");
  message.classList.add("message", "bot-msg");
  message.id = "typingIndicator";

  const avatar = document.createElement("div");
  avatar.classList.add("avatar");
  avatar.textContent = "F";

  const bubble = document.createElement("div");
  bubble.classList.add("msg-bubble");
  bubble.innerHTML = '<div class="typing-dots"><span></span><span></span><span></span></div>';

  message.appendChild(avatar);
  message.appendChild(bubble);
  chatMessages.appendChild(message);
  scrollToBottom();
}

function removeTypingIndicator() {
  const el = document.getElementById("typingIndicator");
  if (el) el.remove();
}

function scrollToBottom() {
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function setLoading(loading) {
  sendBtn.disabled = loading;
  userInput.disabled = loading;
}

function showEmptyState() {
  chatMessages.innerHTML = `
    <div class="empty-state">
      <div class="empty-icon">💬</div>
      <p>Selecione uma conversa ou crie uma nova!</p>
    </div>
  `;
}

// ============================================
//  SESSÕES
// ============================================

async function loadSessions() {
  try {
    const res = await fetch(`${BASE_URL}/sessions`);
    const data = await res.json();
    renderSessionsList(data.sessions || []);
  } catch (e) {
    console.error("Erro ao carregar sessões:", e);
  }
}

function renderSessionsList(sessions) {
  sessionsList.innerHTML = "";

  if (sessions.length === 0) {
    sessionsList.innerHTML = '<p class="no-sessions">Nenhuma conversa ainda</p>';
    return;
  }

  sessions.forEach(session => {
    const item = document.createElement("div");
    item.classList.add("session-item");
    if (session.id === currentSessionId) item.classList.add("active");

    item.innerHTML = `
      <div class="session-info" data-id="${session.id}">
        <p class="session-title">${session.title}</p>
        <span class="session-date">${getDateLabel(session.updatedAt)} · ${session.messageCount} msgs</span>
      </div>
      <button class="session-delete" data-id="${session.id}" title="Apagar">✕</button>
    `;

    item.querySelector(".session-info").addEventListener("click", () => {
      openSession(session.id);
    });

    item.querySelector(".session-delete").addEventListener("click", (e) => {
      e.stopPropagation();
      deleteSession(session.id);
    });

    sessionsList.appendChild(item);
  });
}

async function openSession(sessionId) {
  try {
    const res = await fetch(`${BASE_URL}/sessions/${sessionId}`);
    const data = await res.json();
    const session = data.session;

    currentSessionId = sessionId;
    chatMessages.innerHTML = "";

    if (session.messages.length === 0) {
      addMessage("Oi! Como posso te ajudar? 🚀", false);
    } else {
      session.messages.forEach(msg => {
        addMessage(msg.content, msg.role === "user", msg.timestamp);
      });
    }

    // Atualiza sidebar
    document.querySelectorAll(".session-item").forEach(el => el.classList.remove("active"));
    const activeItem = sessionsList.querySelector(`[data-id="${sessionId}"]`);
    if (activeItem) activeItem.closest(".session-item").classList.add("active");

    userInput.focus();
  } catch (e) {
    console.error("Erro ao abrir sessão:", e);
  }
}

async function createNewSession() {
  try {
    const res = await fetch(`${BASE_URL}/sessions`, { method: "POST" });
    const data = await res.json();
    currentSessionId = data.session.id;

    chatMessages.innerHTML = "";
    addMessage("Oi! Como posso te ajudar? 🚀", false);

    await loadSessions();
    userInput.focus();
  } catch (e) {
    addMessage("❌ Não consegui criar sessão. O servidor tá rodando? (node server.js)", false);
    console.error(e);
  }
}

async function deleteSession(sessionId) {
  try {
    await fetch(`${BASE_URL}/sessions/${sessionId}`, { method: "DELETE" });

    if (currentSessionId === sessionId) {
      currentSessionId = null;
      showEmptyState();
    }

    await loadSessions();
  } catch (e) {
    console.error("Erro ao deletar sessão:", e);
  }
}

// ============================================
//  ENVIO DE MENSAGEM
// ============================================

async function handleSend() {
  const text = userInput.value.trim();
  if (!text || sendBtn.disabled) return;

  if (!currentSessionId) {
    await createNewSession();
  }

  userInput.value = "";
  addMessage(text, true);
  setLoading(true);
  addTypingIndicator();

  try {
    const res = await fetch(`${BASE_URL}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: currentSessionId, message: text })
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || "Erro no servidor");
    }

    const data = await res.json();
    removeTypingIndicator();
    addMessage(data.reply, false);

    // Atualiza a lista (título pode ter mudado)
    await loadSessions();

  } catch (err) {
    removeTypingIndicator();
    addMessage(`❌ Erro: ${err.message}`, false);
    console.error(err);
  } finally {
    setLoading(false);
    userInput.focus();
  }
}

// ============================================
//  EVENTOS
// ============================================

sendBtn.addEventListener("click", handleSend);

userInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    handleSend();
  }
});

btnNewChat.addEventListener("click", createNewSession);

// ============================================
//  INICIALIZA
// ============================================

(async () => {
  await loadSessions();
  showEmptyState();
})();
