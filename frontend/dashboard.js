requireAuth();
const byId = (id) => document.getElementById(id);
const list = byId("tasks-container");
const modal = byId("edit-modal");
const filters = document.querySelectorAll(".filter-btn");
const storageKey = "taskmate.guest.tasks";
let tasks = [];
let filter = "all";
let editing;
const user = guest ? null : JSON.parse(localStorage.getItem("user"));
byId("user-greeting").textContent = guest
  ? "Guest · Saved in this browser"
  : user?.name || "My account";
byId("logout-btn").textContent = guest ? "Exit guest" : "Log out";
byId("logout-btn").onclick = logout;

async function loadTasks() {
  byId("add-task-btn").disabled = true;
  try {
    tasks = guest
      ? JSON.parse(localStorage.getItem(storageKey) || "[]")
      : await apiRequest("/api/tasks");
    render();
    byId("add-task-btn").disabled = false;
  } catch (error) {
    list.textContent = error.message + " ";
    const retry = document.createElement("button");
    retry.textContent = "Retry";
    retry.onclick = loadTasks;
    list.append(retry);
  }
}

async function changeTask(method, id, fields) {
  const path = id ? "/api/tasks/" + id : "/api/tasks";
  let saved;
  if (!guest) saved = await apiRequest(path, method, fields);
  else if (method === "POST")
    saved = {
      ...fields,
      _id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      completed: false,
    };
  else saved = { ...tasks.find((task) => task._id === id), ...fields };
  let next;
  if (method === "POST") next = [saved, ...tasks];
  if (method === "PUT")
    next = tasks.map((task) => (task._id === id ? saved : task));
  if (method === "DELETE") next = tasks.filter((task) => task._id !== id);
  if (guest) localStorage.setItem(storageKey, JSON.stringify(next));
  tasks = next;
  if (method === "POST") filter = "all";
  render();
}

function render() {
  const done = tasks.filter((task) => task.completed).length;
  byId("total-count").textContent = tasks.length;
  byId("pending-count").textContent = tasks.length - done;
  byId("done-count").textContent = done;
  filters.forEach((btn) =>
    btn.classList.toggle("active", btn.dataset.filter === filter),
  );
  const visible = tasks.filter((task) => {
    if (filter === "high") return task.priority === "high";
    if (filter === "completed") return task.completed;
    if (filter === "pending") return !task.completed;
    return true;
  });
  list.replaceChildren();
  if (!visible.length)
    list.textContent = tasks.length
      ? "No tasks match this filter."
      : "Your list is clear. Add your first task to get started.";
  for (const task of visible) {
    const row = byId("task-row").content.firstElementChild.cloneNode(true);
    const check = row.querySelector("input");
    check.checked = task.completed;
    check.setAttribute("aria-label", "Complete " + task.title);
    row.querySelector("strong").textContent = task.title;
    row.querySelector("p").textContent = task.description;
    const badge = row.querySelector("i");
    badge.textContent = task.priority;
    badge.className = task.priority;
    row.querySelector("time").textContent = new Date(
      task.createdAt,
    ).toLocaleDateString();
    check.onchange = async () => {
      check.disabled = true;
      try {
        await changeTask("PUT", task._id, { completed: check.checked });
      } catch (error) {
        render();
        alert(error.message);
      }
    };
    row.querySelector(".delete").onclick = async () => {
      if (!confirm("Delete this task?")) return;
      try {
        await changeTask("DELETE", task._id);
      } catch (error) {
        alert(error.message);
      }
    };
    row.querySelector(".edit").onclick = () => {
      editing = task._id;
      byId("edit-title").value = task.title;
      byId("edit-desc").value = task.description;
      byId("edit-priority").value = task.priority;
      modal.showModal();
    };
    list.append(row);
  }
}
filters.forEach(
  (btn) =>
    (btn.onclick = () => {
      filter = btn.dataset.filter;
      render();
    }),
);
byId("cancel-edit-btn").onclick = () => modal.close();
for (const prefix of ["task", "edit"]) {
  const form = byId(prefix + "-form");
  form.onsubmit = async (event) => {
    event.preventDefault();
    const title = byId(prefix + "-title").value.trim();
    if (!title) return alert("Give your task a title.");
    const fields = {
      title,
      description: byId(prefix + "-desc").value.trim(),
      priority: byId(prefix + "-priority").value,
    };
    const button = event.submitter;
    button.disabled = true;
    try {
      if (prefix === "edit") {
        await changeTask("PUT", editing, fields);
        modal.close();
      } else {
        await changeTask("POST", null, fields);
        form.reset();
      }
    } catch (error) {
      alert(error.message);
    } finally {
      button.disabled = false;
    }
  };
}
loadTasks();
