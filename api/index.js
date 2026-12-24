const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { createHash, randomUUID } = require("node:crypto");
const { get, put } = require("@vercel/blob");

const app = express();
app.use(express.json({ limit: "16kb" }));
app.use((req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});

function clean(value) {
  return typeof value === "string" ? value.trim() : "";
}

// One private document per account. ETags prevent simultaneous edits from silently overwriting each other.
async function readAccount(id) {
  const file = await get("accounts/" + id + ".json", {
    access: "private",
    useCache: false,
  });
  if (!file) return null;
  return {
    account: await new Response(file.stream).json(),
    etag: file.blob.etag,
  };
}
function saveAccount(account, etag) {
  return put("accounts/" + account.id + ".json", JSON.stringify(account), {
    access: "private",
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite: Boolean(etag),
    ifMatch: etag,
  });
}

app.post(["/api/auth/signup", "/api/auth/login"], async (req, res) => {
  const email = clean(req.body?.email).toLowerCase();
  const password = req.body?.password;
  if (
    !/^\S+@\S+\.\S+$/.test(email) ||
    email.length > 254 ||
    typeof password !== "string" ||
    password.length < 6 ||
    bcrypt.truncates(password)
  ) {
    return res
      .status(400)
      .json({
        message:
          "Enter a valid email and a password of at least 6 characters (up to 72 bytes).",
      });
  }
  const id = createHash("sha256").update(email).digest("hex");
  const record = await readAccount(id);
  let account = record?.account;
  if (req.path.endsWith("/signup")) {
    const name = clean(req.body.name);
    if (!name || name.length > 100)
      return res
        .status(400)
        .json({ message: "Enter your name (up to 100 characters)." });
    if (account)
      return res
        .status(409)
        .json({ message: "This email already has an account. Please log in." });
    account = {
      id,
      email,
      name,
      passwordHash: await bcrypt.hash(password, 12),
      tasks: [],
    };
    await saveAccount(account);
  } else if (
    !account ||
    !(await bcrypt.compare(password, account.passwordHash))
  ) {
    return res
      .status(401)
      .json({
        message:
          "Email or password didn't match. If you used the previous service, create a new account.",
      });
  }
  const token = jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "7d" });
  res.json({ token, user: { id, email, name: account.name } });
});

app.use("/api/tasks", async (req, res, next) => {
  let id;
  try {
    const token = req.get("Authorization")?.split(" ")[1];
    id = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    }).id;
  } catch {
    return res.status(401).json({ message: "Please log in again." });
  }
  const record = await readAccount(id);
  if (!record) return res.status(401).json({ message: "Account unavailable." });
  req.record = record;
  next();
});
app.get("/api/tasks", (req, res) => res.json(req.record.account.tasks));

app.route("/api/tasks").post(writeTask);
app.route("/api/tasks/:id").put(writeTask).delete(writeTask);

async function writeTask(req, res) {
  const { account, etag } = req.record;
  const creating = req.method === "POST";
  const task = creating
    ? {
        _id: randomUUID(),
        createdAt: new Date().toISOString(),
        completed: false,
        priority: "medium",
        description: "",
      }
    : account.tasks.find((item) => item._id === req.params.id);
  if (!task) return res.status(404).json({ message: "Task no longer exists." });
  if (req.method === "DELETE") {
    account.tasks = account.tasks.filter((item) => item !== task);
  } else {
    const { title, description, priority, completed } = req.body || {};
    if (title !== undefined) task.title = clean(title);
    if (description !== undefined) task.description = clean(description);
    if (priority !== undefined) task.priority = priority;
    if (completed !== undefined) task.completed = completed;
    if (
      !task.title ||
      task.title.length > 300 ||
      task.description.length > 3000 ||
      !["low", "medium", "high"].includes(task.priority) ||
      typeof task.completed !== "boolean"
    ) {
      return res
        .status(400)
        .json({
          message:
            "Check the priority and keep titles under 301 characters and notes under 3,001.",
        });
    }
    if (creating) account.tasks.unshift(task);
  }
  await saveAccount(account, etag);
  res.json(task);
}

app.use((error, req, res, next) => {
  console.error(error.name);
  if (error.name === "BlobPreconditionFailedError")
    return res
      .status(409)
      .json({
        message:
          "Your list changed in another tab. Reload before trying again.",
      });
  res
    .status(500)
    .json({ message: "Could not access your workspace. Please retry." });
});
module.exports = app;
