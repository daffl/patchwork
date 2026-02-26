// stand-in for the real thing, coming soon...

import type { AutomergeUrl, DocHandle, Repo } from "@automerge/automerge-repo";

type TaskDoc<Input, Result> = {
  input: Input;
  importUrl: string;
  runs: RunInfo<Result>[];
};

type RunInfo<Result> = {
  workerUrl: AutomergeUrl;
  status: 'succeeded' | 'failed';
  result?: Result; // only if status === 'succeeded'
  log?: [number, string][];
  startTime: number;
  endTime: number;
};

type TaskQueueDoc = {
  pending: AutomergeUrl[]; // ids of task documents
  done: AutomergeUrl[]; // ids of task documents
};

export interface ThisTask {
  repo: Repo;
}

export class TaskQueueInterface {
  static async for(repo: Repo, url: AutomergeUrl) {
    const handle = await repo.find<TaskQueueDoc>(url);
    return new TaskQueueInterface(repo, handle);
  }

  private constructor(private readonly repo: Repo, private readonly handle: DocHandle<TaskQueueDoc>) { }

  addTask(task: { importUrl: URL, input: any }): void;
  addTask(task: { code: string, input: any }): void;
  addTask(task: { importUrl?: URL; code?: string; input: any }) {
    const importUrl =
      task.code ?
        `data:application/javascript;base64,${btoa(task.code)}` :
        '' + task.importUrl;
    const taskDoc = this.repo.create<TaskDoc<any, any>>({ input: task.input, importUrl, runs: [] });
    this.handle.change((doc) => doc.pending.push(taskDoc.url));
  }
}