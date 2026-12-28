import { beforeEach, describe, expect, it } from "vitest";
import { EmailNotSentError } from "../email/email-provider";
import { BackgroundTasks } from "./background-tasks";

describe("BackgroundTasks", () => {
  let events: string[];
  let tasks: BackgroundTasks;

  beforeEach(() => {
    events = [];
    tasks = new BackgroundTasks({ error: (message: string) => void events.push(message) });
  });

  it("starts only after the current work, such as answering a request", async () => {
    tasks.run("Test", async () => void events.push("task"));
    await Promise.resolve();
    events.push("answer");
    await tasks.finish();
    expect(events).toEqual(["answer", "task"]);
  });

  it("waits for every task, including one that another task started", async () => {
    tasks.run("First", async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      tasks.run("Second", async () => void events.push("second"));
      events.push("first");
    });
    await tasks.finish();
    expect(events).toEqual(["first", "second"]);
  });

  it("logs a failure and keeps going", async () => {
    tasks.run("Broken", () => Promise.reject(new EmailNotSentError("The provider is down")));
    tasks.run("Working", async () => void events.push("done"));
    await expect(tasks.finish()).resolves.toBeUndefined();
    expect(events).toHaveLength(2);
    expect(events.join("\n")).toContain("Broken failed: EmailNotSentError: The provider is down");
    expect(events).toContain("done");
  });

  it("has nothing to wait for when nothing runs", async () => {
    await expect(tasks.finish()).resolves.toBeUndefined();
  });
});
