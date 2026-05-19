const STORAGE_KEY = "life-growth-os-v1";
const TOTAL_PLAN_DAYS = 30;

const defaultTasks = [
  { id: "english-speaking", text: "英语口语练习 30 分钟", done: false },
  { id: "short-video", text: "完成 1 条短视频选题 / 拍摄 / 发布", done: false },
  { id: "fitness", text: "记录体重并完成饮食控制", done: false },
  { id: "review", text: "完成每日复盘", done: false },
];

const state = loadState();
const today = getDateKey();
let mediaRecorder = null;
let recordingChunks = [];
let recordingStream = null;

function loadState() {
  const fallback = {
    checkins: [],
    days: {},
    records: [],
    planStartDate: null,
    planProgress: {},
  };

  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return {
      ...fallback,
      ...parsed,
      days: parsed?.days || {},
      records: parsed?.records || [],
      checkins: parsed?.checkins || [],
      planProgress: parsed?.planProgress || {},
    };
  } catch {
    return fallback;
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function getDateKey(date = new Date()) {
  const offsetDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return offsetDate.toISOString().slice(0, 10);
}

function getTodayData() {
  if (!state.days[today]) {
    state.days[today] = {
      tasks: defaultTasks.map((task) => ({ ...task })),
      english: null,
      video: null,
      fitness: null,
      review: null,
    };
  }

  return state.days[today];
}

function initializePlanStartDate() {
  if (!state.planStartDate) {
    state.planStartDate = today;
    saveState();
  }
}

function parseDateKey(dateKey) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function clampDay(day) {
  return Math.min(Math.max(day, 1), TOTAL_PLAN_DAYS);
}

function getAutoPlanDay() {
  initializePlanStartDate();
  const start = parseDateKey(state.planStartDate);
  const current = parseDateKey(today);
  const diff = Math.floor((current - start) / 86400000);
  return clampDay(diff + 1);
}

let selectedPlanDay = getAutoPlanDay();

function getPlan(day) {
  return (window.DAILY_PLANS || []).find((plan) => plan.day === day);
}

function getTodayPlanProgress() {
  const autoDay = getAutoPlanDay();
  if (!state.planProgress[today]) {
    state.planProgress[today] = {
      day: autoDay,
      tasksVisible: false,
      completed: {
        english: false,
        video: false,
        fitness: false,
      },
    };
  }

  state.planProgress[today].day = autoDay;
  state.planProgress[today].completed = {
    english: false,
    video: false,
    fitness: false,
    ...state.planProgress[today].completed,
  };
  state.planProgress[today].englishDetail = {
    videoDone: false,
    captionsDone: false,
    shadowingDone: false,
    recordingDone: false,
    chatDone: false,
    sentenceReads: [false, false, false, false, false],
    recording: null,
    ...state.planProgress[today].englishDetail,
  };
  state.planProgress[today].englishDetail.sentenceReads = [
    ...(state.planProgress[today].englishDetail.sentenceReads || []),
    false,
    false,
    false,
    false,
    false,
  ].slice(0, 5);
  return state.planProgress[today];
}

function formatDateLabel() {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(new Date());
}

function calculateStreak() {
  const checked = new Set(state.checkins);
  let streak = 0;
  const cursor = new Date();

  while (checked.has(getDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return streak;
}

function getAllTasks() {
  return Object.values(state.days).flatMap((day) => day.tasks || []);
}

function getRecordsByType(type) {
  return state.records.filter((record) => record.type === type);
}

function createTextBlock(title, content) {
  const block = document.createElement("div");
  block.className = "plan-detail";
  const label = document.createElement("strong");
  label.textContent = title;
  const text = document.createElement("p");
  text.textContent = content;
  block.append(label, text);
  return block;
}

function createListBlock(title, items, ordered = false) {
  const block = document.createElement("div");
  block.className = "plan-detail";
  const label = document.createElement("strong");
  label.textContent = title;
  const list = document.createElement(ordered ? "ol" : "ul");
  items.forEach((item) => {
    const li = document.createElement("li");
    li.textContent = typeof item === "string" ? item : item.en;
    list.append(li);
  });
  block.append(label, list);
  return block;
}

function getSentenceEnglish(sentence) {
  return typeof sentence === "string" ? sentence : sentence.en;
}

function getSentenceChinese(sentence) {
  return typeof sentence === "string" ? "" : sentence.zh;
}

function setEnglishTaskDoneIfReady(progress) {
  const detail = progress.englishDetail;
  progress.completed.english = Boolean(
    detail.videoDone &&
      detail.shadowingDone &&
      detail.recordingDone &&
      detail.chatDone &&
      detail.sentenceReads.every(Boolean),
  );
}

function buildChatPracticePrompt(plan) {
  const sentences = plan.english.sentences
    .map((sentence, index) => `${index + 1}. ${getSentenceEnglish(sentence)}${getSentenceChinese(sentence) ? ` (${getSentenceChinese(sentence)})` : ""}`)
    .join("\n");

  return `你现在是我的英语口语陪练。请用简单英文和我进行对练，并在我回答后用中文指出错误、给出更自然的英文表达。

今天主题：${plan.english.theme}
练习目标：${plan.english.practiceGoal || plan.english.speakingTask}

今日句子：
${sentences}

陪练方式：
1. 先用英文问我一个简单问题。
2. 每次只问一个问题。
3. 等我回答后，纠正我的语法、发音表达思路和更自然说法。
4. 尽量使用 A2-B1 难度英文。
5. 围绕今天主题连续陪我练 10 轮。`;
}

function createActionButton(text, done, onClick, disabled = false) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `mini-action-button${done ? " done" : ""}`;
  button.textContent = done ? `已完成 · ${text}` : text;
  button.disabled = disabled;
  button.addEventListener("click", onClick);
  return button;
}

function renderEnglishPracticePanel() {
  const panel = document.querySelector("#englishPracticePanel");
  const plan = getPlan(selectedPlanDay);
  const autoDay = getAutoPlanDay();
  const isTodayPlan = selectedPlanDay === autoDay;
  const progress = getTodayPlanProgress();
  const detail = progress.englishDetail;
  panel.innerHTML = "";

  if (!plan) {
    panel.className = "english-practice-panel empty-state";
    panel.textContent = "没有找到今天的英语计划。";
    return;
  }

  panel.className = "english-practice-panel";

  const videoCard = document.createElement("section");
  videoCard.className = "english-subpanel";
  videoCard.innerHTML = `
    <div class="subpanel-head">
      <div>
        <p class="eyebrow">Daily Video</p>
        <h3>${plan.english.videoTitle || plan.english.theme}</h3>
      </div>
      <a class="resource-link" href="${plan.english.videoUrl || "#"}" target="_blank" rel="noreferrer">打开视频</a>
    </div>
    <p class="muted-line">练习目标：${plan.english.practiceGoal || plan.english.speakingTask}</p>
    <p class="muted-line">备用搜索：${plan.english.backupSearch || plan.english.material}</p>
  `;
  videoCard.append(
    createActionButton(
      "视频已学习",
      detail.videoDone,
      () => {
        detail.videoDone = !detail.videoDone;
        setEnglishTaskDoneIfReady(progress);
        saveState();
        render();
      },
      !isTodayPlan,
    ),
  );

  const flowCard = document.createElement("section");
  flowCard.className = "english-subpanel";
  const steps = [
    { key: "videoDone", text: "Step 1：听视频 1 遍" },
    { key: "captionsDone", text: "Step 2：看字幕理解" },
    { key: "shadowingDone", text: "Step 3：Shadowing 跟读 3 遍" },
    { key: "recordingDone", text: "Step 4：录音复述 30 秒" },
    { key: "chatDone", text: "Step 5：开口对练" },
  ];
  const flowTitle = document.createElement("h3");
  flowTitle.textContent = "今日完整流程";
  const flowList = document.createElement("div");
  flowList.className = "flow-list";
  steps.forEach((step) => {
    const row = document.createElement("button");
    row.type = "button";
    row.className = `flow-step${detail[step.key] ? " done" : ""}`;
    row.disabled = !isTodayPlan || step.key === "recordingDone";
    row.textContent = detail[step.key] ? `已完成 · ${step.text}` : step.text;
    row.addEventListener("click", () => {
      if (step.key === "recordingDone") return;
      detail[step.key] = !detail[step.key];
      setEnglishTaskDoneIfReady(progress);
      saveState();
      render();
    });
    flowList.append(row);
  });
  flowCard.append(flowTitle, flowList);

  const sentenceCard = document.createElement("section");
  sentenceCard.className = "english-subpanel";
  const sentenceTitle = document.createElement("h3");
  sentenceTitle.textContent = "今日口语句子";
  const sentenceList = document.createElement("div");
  sentenceList.className = "sentence-list";
  plan.english.sentences.forEach((sentence, index) => {
    const row = document.createElement("div");
    row.className = `sentence-item${detail.sentenceReads[index] ? " done" : ""}`;
    const textWrap = document.createElement("div");
    const en = document.createElement("strong");
    en.textContent = getSentenceEnglish(sentence);
    const zh = document.createElement("span");
    zh.textContent = getSentenceChinese(sentence);
    textWrap.append(en, zh);
    const button = createActionButton(
      "我已朗读20遍",
      detail.sentenceReads[index],
      () => {
        detail.sentenceReads[index] = !detail.sentenceReads[index];
        setEnglishTaskDoneIfReady(progress);
        saveState();
        render();
      },
      !isTodayPlan,
    );
    row.append(textWrap, button);
    sentenceList.append(row);
  });
  sentenceCard.append(sentenceTitle, sentenceList);

  const recorderCard = document.createElement("section");
  recorderCard.className = "english-subpanel";
  const recordingSupported = Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
  const audioId = "englishRecordingPlayer";
  recorderCard.innerHTML = `
    <h3>录音复述 30 秒</h3>
    <p class="muted-line">${detail.recordingDone ? "今天已保存录音。" : "今天还没有保存录音。"}</p>
    ${recordingSupported ? `<audio id="${audioId}" controls ${detail.recording?.dataUrl ? `src="${detail.recording.dataUrl}"` : ""}></audio>` : '<p class="support-warning">当前浏览器不支持录音，建议用 Chrome / Edge 并通过 http://127.0.0.1:5173 打开。</p>'}
  `;
  const recorderActions = document.createElement("div");
  recorderActions.className = "button-row";
  const startButton = createActionButton("开始录音", false, startEnglishRecording, !isTodayPlan || !recordingSupported);
  const stopButton = createActionButton("停止录音", false, stopEnglishRecording, !isTodayPlan || !recordingSupported);
  const playButton = createActionButton(
    "播放录音",
    detail.recordingDone,
    () => document.querySelector(`#${audioId}`)?.play(),
    !detail.recording?.dataUrl,
  );
  recorderActions.append(startButton, stopButton, playButton);
  recorderCard.append(recorderActions);

  const chatCard = document.createElement("section");
  chatCard.className = "english-subpanel";
  const prompt = buildChatPracticePrompt(plan);
  chatCard.innerHTML = `
    <h3>复制到 ChatGPT 对练</h3>
    <textarea class="prompt-preview" rows="7" readonly>${prompt}</textarea>
    <p class="muted-line" id="copyPromptStatus">${detail.chatDone ? "对练已标记完成。" : "复制后粘贴到 ChatGPT，即可开始一问一答练习。"}</p>
  `;
  const chatActions = document.createElement("div");
  chatActions.className = "button-row";
  chatActions.append(
    createActionButton(
      "复制对练提示词",
      false,
      async () => {
        await copyText(prompt);
        document.querySelector("#copyPromptStatus").textContent = "已复制，可以粘贴到 ChatGPT 开始对练。";
      },
      !isTodayPlan,
    ),
    createActionButton(
      "对练完成",
      detail.chatDone,
      () => {
        detail.chatDone = !detail.chatDone;
        setEnglishTaskDoneIfReady(progress);
        saveState();
        render();
      },
      !isTodayPlan,
    ),
  );
  chatCard.append(chatActions);

  panel.append(videoCard, flowCard, sentenceCard, recorderCard, chatCard);
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.append(textarea);
  textarea.select();
  document.execCommand("copy");
  textarea.remove();
}

async function startEnglishRecording() {
  const progress = getTodayPlanProgress();
  const detail = progress.englishDetail;
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    alert("当前浏览器不支持录音。请使用 Chrome / Edge，并通过 http://127.0.0.1:5173 打开。");
    return;
  }

  if (mediaRecorder?.state === "recording") return;

  recordingChunks = [];
  try {
    recordingStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    alert("无法获取麦克风权限。请允许浏览器使用麦克风后再试。");
    return;
  }
  mediaRecorder = new MediaRecorder(recordingStream);
  mediaRecorder.addEventListener("dataavailable", (event) => {
    if (event.data.size > 0) recordingChunks.push(event.data);
  });
  mediaRecorder.addEventListener("stop", async () => {
    const blob = new Blob(recordingChunks, { type: mediaRecorder.mimeType || "audio/webm" });
    const dataUrl = await blobToDataUrl(blob);
    detail.recording = {
      dataUrl,
      mimeType: blob.type,
      createdAt: Date.now(),
    };
    detail.recordingDone = true;
    setEnglishTaskDoneIfReady(progress);
    recordingStream?.getTracks().forEach((track) => track.stop());
    recordingStream = null;
    try {
      saveState();
    } catch {
      detail.recording = null;
      detail.recordingDone = false;
      saveState();
      alert("录音太大，浏览器本地空间不足。请缩短录音到 30 秒以内。");
    }
    render();
  });
  mediaRecorder.start();
}

function stopEnglishRecording() {
  if (mediaRecorder?.state === "recording") {
    mediaRecorder.stop();
  }
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function renderDayOptions() {
  const select = document.querySelector("#daySelect");
  if (select.childElementCount) {
    select.value = String(selectedPlanDay);
    return;
  }

  for (let day = 1; day <= TOTAL_PLAN_DAYS; day += 1) {
    const option = document.createElement("option");
    option.value = String(day);
    option.textContent = `Day ${day}`;
    select.append(option);
  }
  select.value = String(selectedPlanDay);
}

function renderDailyPlan() {
  const plan = getPlan(selectedPlanDay);
  const autoDay = getAutoPlanDay();
  const progress = getTodayPlanProgress();
  const isTodayPlan = selectedPlanDay === autoDay;
  const list = document.querySelector("#dailyPlanList");
  list.innerHTML = "";

  document.querySelector("#planDayLabel").textContent = `Day ${selectedPlanDay} / ${TOTAL_PLAN_DAYS}`;
  document.querySelector("#planStatusLabel").textContent = isTodayPlan ? "今天" : "查看模式";

  if (!plan) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "没有找到这一天的计划。";
    list.append(empty);
    return;
  }

  if (isTodayPlan) {
    progress.tasksVisible = true;
    saveState();
  }

  const cards = [
    {
      key: "english",
      title: "英语口语",
      subtitle: plan.english.theme,
      hint: "在下方英语执行区完成",
    },
    {
      key: "video",
      title: "抖音 / TikTok 短视频",
      subtitle: plan.video.theme,
      hint: "拍摄并记录发布",
    },
    {
      key: "fitness",
      title: "减肥",
      subtitle: plan.fitness.workout,
      hint: "完成运动并记录体重",
    },
  ];

  cards.forEach((card) => {
    const done = Boolean(progress.completed[card.key]);
    const article = document.createElement("div");
    article.className = `task-summary-row${done && isTodayPlan ? " complete" : ""}`;

    const titleWrap = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = card.title;
    const subtitle = document.createElement("p");
    subtitle.textContent = `${card.subtitle} · ${card.hint}`;
    titleWrap.append(title, subtitle);

    const button = document.createElement("button");
    button.className = `task-complete-button${done && isTodayPlan ? " done" : ""}`;
    button.type = "button";
    button.disabled = !isTodayPlan || card.key === "english";
    button.textContent = isTodayPlan
      ? card.key === "english"
        ? done
          ? "英语已完成"
          : "到英语模块完成"
        : done
          ? "已完成"
          : "完成"
      : "仅今日可打卡";
    button.addEventListener("click", () => {
      if (card.key === "english") return;
      progress.completed[card.key] = !progress.completed[card.key];
      progress.tasksVisible = true;
      saveState();
      render();
    });

    article.append(titleWrap, button);
    list.append(article);
  });
}

function renderExecutionSummaries() {
  const plan = getPlan(selectedPlanDay);
  const videoSummary = document.querySelector("#videoExecutionSummary");
  const fitnessSummary = document.querySelector("#fitnessExecutionSummary");
  if (!plan) return;

  videoSummary.innerHTML = `
    <div class="summary-line"><strong>今日主题</strong><span>${plan.video.theme}</span></div>
    <div class="summary-line"><strong>15秒脚本</strong><span>${plan.video.script}</span></div>
    <div class="summary-line"><strong>发布要求</strong><span>${plan.video.requirements.join(" / ")}</span></div>
  `;

  fitnessSummary.innerHTML = `
    <div class="summary-line"><strong>今日运动</strong><span>${plan.fitness.workout}</span></div>
    <div class="summary-line"><strong>饮食要求</strong><span>${plan.fitness.diet}</span></div>
    <div class="summary-line"><strong>喝水目标</strong><span>${plan.fitness.water}</span></div>
    <div class="summary-line"><strong>最低标准</strong><span>${plan.fitness.minimum}</span></div>
  `;
}

function renderTasks() {
  const day = getTodayData();
  const taskList = document.querySelector("#taskList");
  taskList.innerHTML = "";

  day.tasks.forEach((task) => {
    const label = document.createElement("label");
    label.className = `task-item${task.done ? " done" : ""}`;

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = task.done;
    checkbox.addEventListener("change", () => {
      task.done = checkbox.checked;
      saveState();
      render();
    });

    const text = document.createElement("span");
    text.textContent = task.text;

    label.append(checkbox, text);
    taskList.append(label);
  });
}

function renderStats() {
  const tasks = getAllTasks();
  const completed = tasks.filter((task) => task.done).length;
  const planCompletedCount = Object.values(getTodayPlanProgress().completed).filter(Boolean).length;
  const englishMinutes = getRecordsByType("english").reduce(
    (sum, record) => sum + Number(record.duration || 0),
    0,
  );
  const videoCount = getRecordsByType("video").length;
  const weights = getRecordsByType("fitness")
    .map((record) => Number(record.weight))
    .filter(Boolean);
  const firstWeight = weights[0];
  const lastWeight = weights.at(-1);
  const weightDiff = firstWeight && lastWeight ? (lastWeight - firstWeight).toFixed(1) : null;

  document.querySelector("#todayLabel").textContent = formatDateLabel();
  document.querySelector("#streakLabel").textContent = `连续 ${calculateStreak()} 天`;
  document.querySelector("#totalCheckins").textContent = state.checkins.length;
  document.querySelector("#taskRate").textContent = tasks.length
    ? `${Math.round(((completed + planCompletedCount) / (tasks.length + 3)) * 100)}%`
    : "0%";
  document.querySelector("#englishMinutes").textContent = englishMinutes;
  document.querySelector("#videoCount").textContent = videoCount;
  document.querySelector("#currentWeight").textContent = lastWeight ? `${lastWeight}kg` : "--";
  document.querySelector("#weightDelta").textContent = weightDiff ? `${weightDiff}kg` : "--";

  const checkedToday = state.checkins.includes(today);
  const progress = getTodayPlanProgress();
  const allPlanTasksDone = ["english", "video", "fitness"].every((key) => progress.completed[key]);
  document.querySelector("#checkinBtn").disabled = !progress.tasksVisible || !allPlanTasksDone;
  document.querySelector("#checkinBtn").classList.toggle("checked", checkedToday);
  document.querySelector("#checkinBtn span").textContent = checkedToday ? "今日已打卡" : "完成今日打卡";
  document.querySelector("#checkinHint").textContent = checkedToday
    ? "继续补充记录，明天保持"
    : allPlanTasksDone
      ? "三大任务已完成，可以记录今天"
      : "先完成今日三大任务，再进行总打卡";
}

function renderHistory() {
  const historyList = document.querySelector("#historyList");
  const recent = [...state.records].reverse().slice(0, 8);
  historyList.innerHTML = "";

  if (!recent.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "还没有记录。先从今天的英语、视频、体重或复盘开始。";
    historyList.append(empty);
    return;
  }

  recent.forEach((record) => {
    const item = document.createElement("article");
    item.className = "history-item";
    const title = document.createElement("strong");
    title.textContent = `${record.date} · ${record.label}`;
    const detail = document.createElement("p");
    detail.textContent = record.summary;
    item.append(title, detail);
    historyList.append(item);
  });
}

function addRecord(record) {
  state.records.push({ id: crypto.randomUUID(), date: today, createdAt: Date.now(), ...record });
  saveState();
  render();
}

function render() {
  renderDayOptions();
  renderDailyPlan();
  renderExecutionSummaries();
  renderEnglishPracticePanel();
  renderTasks();
  renderStats();
  renderHistory();
}

document.querySelector("#daySelect").addEventListener("change", (event) => {
  selectedPlanDay = clampDay(Number(event.target.value));
  render();
});

document.querySelector("#prevDayBtn").addEventListener("click", () => {
  selectedPlanDay = clampDay(selectedPlanDay - 1);
  render();
});

document.querySelector("#nextDayBtn").addEventListener("click", () => {
  selectedPlanDay = clampDay(selectedPlanDay + 1);
  render();
});

document.querySelector("#customTaskForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = document.querySelector("#customTaskInput");
  const text = input.value.trim();
  if (!text) return;

  getTodayData().tasks.push({ id: crypto.randomUUID(), text, done: false });
  input.value = "";
  saveState();
  render();
});

document.querySelector("#resetTodayBtn").addEventListener("click", () => {
  getTodayData().tasks = defaultTasks.map((task) => ({ ...task }));
  saveState();
  render();
});

document.querySelector("#checkinBtn").addEventListener("click", () => {
  const progress = getTodayPlanProgress();
  const allPlanTasksDone = ["english", "video", "fitness"].every((key) => progress.completed[key]);
  if (!progress.tasksVisible || !allPlanTasksDone) return;

  if (!state.checkins.includes(today)) {
    state.checkins.push(today);
  }
  saveState();
  render();
});

document.querySelector("#englishForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const duration = document.querySelector("#englishDuration").value;
  const topic = document.querySelector("#englishTopic").value.trim();
  const note = document.querySelector("#englishNote").value.trim();
  getTodayData().english = { duration, topic, note };
  addRecord({
    type: "english",
    label: "英语记录",
    duration,
    summary: `${duration || 0} 分钟 · ${topic || "未填写主题"}${note ? ` · ${note}` : ""}`,
  });
  event.target.reset();
});

document.querySelector("#videoForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const platform = document.querySelector("#videoPlatform").value;
  const title = document.querySelector("#videoTitle").value.trim();
  const note = document.querySelector("#videoNote").value.trim();
  getTodayData().video = { platform, title, note };
  addRecord({
    type: "video",
    label: "视频发布",
    summary: `${platform} · ${title || "未填写标题"}${note ? ` · ${note}` : ""}`,
  });
  event.target.reset();
});

document.querySelector("#fitnessForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const weight = document.querySelector("#weightInput").value;
  const workout = document.querySelector("#workoutInput").value.trim();
  const diet = document.querySelector("#dietNote").value.trim();
  getTodayData().fitness = { weight, workout, diet };
  addRecord({
    type: "fitness",
    label: "减肥记录",
    weight,
    summary: `${weight || "--"}kg · ${workout || "未填写运动"}${diet ? ` · ${diet}` : ""}`,
  });
  event.target.reset();
});

document.querySelector("#reviewForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const win = document.querySelector("#winText").value.trim();
  const improve = document.querySelector("#improveText").value.trim();
  getTodayData().review = { win, improve };
  addRecord({
    type: "review",
    label: "每日复盘",
    summary: `做得好：${win || "未填写"} · 优化：${improve || "未填写"}`,
  });
  event.target.reset();
});

render();
