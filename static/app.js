const $ = (id) => document.getElementById(id);
const input = $("answer");
const send = $("send");
const pass = $("pass");
const restart = $("restart");
const result = $("result");

// answering: waiting for a reply | next: result on screen | retry: loading failed | busy
let mode = "busy";
let question = null;
let gameId = sessionStorage.getItem("gameId");

async function post(path, body) {
  let response;
  try {
    response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw { message: "The quiz server is not running. Start it again with python3 server.py." };
  }
  const data = await response.json();
  if (!response.ok) throw { code: data.error, message: data.message };
  return data;
}

function setMode(next) {
  mode = next;
  const busy = next === "busy";
  input.disabled = next !== "answering";
  send.disabled = busy;
  restart.disabled = busy;
  pass.hidden = next !== "answering";
  send.textContent = { next: "Next", retry: "Try again" }[next] || "Shoot";
  if (next === "answering") input.focus();
  else if (!busy) send.focus();
}

function showState(state) {
  $("score").textContent = state.score;
  $("answered").textContent = state.answered;
  $("level").textContent = state.level;
  $("level-name").textContent = state.levelName;
  $("ticks").replaceChildren(...Array.from({ length: state.levels }, (_, i) => {
    const tick = document.createElement("i");
    tick.classList.toggle("on", i < state.level);
    return tick;
  }));
}

function showResult(title, ...lines) {
  const heading = document.createElement("strong");
  heading.textContent = title;
  result.replaceChildren(heading, ...lines.map((line) => {
    const p = document.createElement("p");
    p.textContent = line;
    return p;
  }));
}

async function loadQuestion() {
  setMode("busy");
  result.replaceChildren();
  input.value = "";
  $("question").textContent = "Setting up the next question…";
  document.body.classList.add("waiting");
  try {
    const state = await post("/api/question", { gameId });
    gameId = state.gameId;
    sessionStorage.setItem("gameId", gameId);
    question = state.question;
    showState(state);
    $("question").textContent = question.text;
    setMode("answering");
  } catch (error) {
    $("question").textContent = error.code === "no_key" ? "Add your OpenAI key to kick off" : "Play has stopped";
    const p = document.createElement("p");
    p.textContent = error.message;
    p.style.marginTop = "26px";
    result.replaceChildren(p);
    setMode("retry");
  }
  document.body.classList.remove("waiting");
}

async function submit(passed) {
  const answer = input.value.trim();
  if (!answer && !passed) return input.focus();
  setMode("busy");
  result.replaceChildren();
  try {
    const state = await post("/api/answer", { gameId, questionId: question.id, answer, pass: passed });
    if (state.correct) {
      await shoot();
      showState(state);
      bumpScore();
      showResult("Goal!", state.fact, ...(state.levelUp ? [`Moving up to ${state.levelName}.`] : []));
    } else {
      showState(state);
      showResult(passed ? `It was ${state.answer}` : `Off target. It was ${state.answer}`, state.fact);
    }
    setMode("next");
  } catch (error) {
    if (error.code === "no_game" || error.code === "stale") return loadQuestion();
    showResult("That didn’t go through", error.message);
    setMode("answering");
  }
}

// A correct answer sends the ball from the chat box into the goal.
async function shoot() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  window.scrollTo({ top: 0, behavior: "smooth" });
  const ball = $("ball");
  const pitch = ball.parentElement.getBoundingClientRect();
  const from = send.getBoundingClientRect();
  const x = (px) => px - pitch.left - 13;
  const start = [x(from.left + from.width / 2), from.top - pitch.top];
  const end = [x(pitch.left + pitch.width / 2), -24];
  const bend = [x(from.right + 40 > innerWidth ? from.left : from.right + 40), (start[1] + end[1]) / 2];
  const at = ([left, top], scale) => `translate(${left}px, ${top}px) scale(${scale})`;
  await ball.animate([
    { transform: at(start, 1), opacity: 1 },
    { transform: at(bend, .85), opacity: 1 },
    { transform: at(end, .6), opacity: 1 },
  ], { duration: 650, easing: "ease-out" }).finished;
}

function bumpScore() {
  const score = $("score");
  score.classList.remove("bump");
  void score.offsetWidth; // restart the animation
  score.classList.add("bump");
}

$("form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (mode === "answering") submit(false);
  else if (mode !== "busy") loadQuestion();
});
pass.addEventListener("click", () => submit(true));
restart.addEventListener("click", () => {
  gameId = null;
  sessionStorage.removeItem("gameId");
  loadQuestion();
});

function setPitch(color) {
  const root = document.documentElement;
  root.dataset.pitch = color;
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue("--grass").trim();
}

const colors = [...document.querySelectorAll('input[name="pitch"]')];
const saved = colors.find((c) => c.value === document.documentElement.dataset.pitch) || colors[0];
saved.checked = true;
setPitch(saved.value);
$("colors").addEventListener("change", (event) => {
  setPitch(event.target.value);
  try { localStorage.setItem("pitch", event.target.value); } catch { /* private browsing: lasts until reload */ }
  if (mode === "answering" && matchMedia("(pointer: fine)").matches && !event.target.matches(":focus-visible")) input.focus();
});

let started = false;

function showQuiz(name) {
  $("player").textContent = name;
  $("player").setAttribute("aria-label", `${name}, change name`);
  document.documentElement.dataset.view = "quiz";
  if (!started) {
    started = true;
    loadQuestion();
  } else if (mode === "answering") input.focus();
}

function showWelcome() {
  document.documentElement.dataset.view = "welcome";
  $("name").value = localStorage.getItem("playerName") || "";
  $("name").select();
}

// The name stays in this browser. It is remembered for the next visit, but each visit starts on the welcome screen.
$("name-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = $("name").value.trim();
  if (!name) return $("name").focus();
  sessionStorage.setItem("playerName", name);
  localStorage.setItem("playerName", name);
  showQuiz(name);
});
$("player").addEventListener("click", showWelcome);

showState({ score: 0, answered: 0, level: 1, levels: 8, levelName: "Kickabout" });
const playerName = sessionStorage.getItem("playerName");
if (playerName) showQuiz(playerName);
else showWelcome();
