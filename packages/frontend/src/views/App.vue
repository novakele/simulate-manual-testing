<script setup lang="ts">
import Button from "primevue/button";
import type { ScopeInfo, SentRecord, SimStatus, Stop, Target } from "shared";
import { computed, onMounted, reactive, ref } from "vue";

import Switch from "@/components/Switch.vue";
import { DEFAULT_HEADER_PAYLOADS, DEFAULT_PAYLOADS } from "@/payloads";
import { useSDK } from "@/plugins/sdk";

const sdk = useSDK();

const ON_OFF = [
  { id: false, label: "Off" },
  { id: true, label: "On" },
] as const;

const TARGETS: { key: Target; label: string; tip: string }[] = [
  {
    key: "query",
    label: "Query parameters",
    tip: "A value after ? in the URL",
  },
  {
    key: "body",
    label: "Body parameters",
    tip: "A form or JSON value in the body",
  },
  { key: "path", label: "Path", tip: "Adds a segment at the end of the path" },
  {
    key: "headers",
    label: "Headers",
    tip: "Forwarding and override headers, with their own payload list",
  },
];

type StopMode = Stop["mode"];
const STOP_MODES: { id: StopMode; label: string; tip: string }[] = [
  { id: "requests", label: "Count", tip: "Stop after this many requests" },
  { id: "duration", label: "Duration", tip: "Stop after this much time" },
  { id: "time", label: "Clock", tip: "Stop at a time of day" },
];

type Stored = {
  scopeId?: string;
  targets?: Record<Target, boolean>;
  delaySec?: number;
  jitterSec?: number;
  stopMode?: StopMode;
  stopCount?: number;
  stopMinutes?: number;
  stopTime?: string;
  seedLimit?: number;
  payloadsText?: string;
  headerPayloadsText?: string;
};

type Form = {
  scopeId: string | undefined;
  targets: Record<Target, boolean>;
  delaySec: number;
  jitterSec: number;
  stopMode: StopMode;
  stopCount: number;
  stopMinutes: number;
  stopTime: string;
  seedLimit: number;
  payloadsText: string;
  headerPayloadsText: string;
};

const form = reactive<Form>({
  scopeId: undefined,
  targets: { query: true, body: true, path: true, headers: true },
  delaySec: 5,
  jitterSec: 3,
  stopMode: "requests",
  stopCount: 200,
  stopMinutes: 30,
  stopTime: "17:30",
  seedLimit: 300,
  payloadsText: DEFAULT_PAYLOADS.join("\n"),
  headerPayloadsText: DEFAULT_HEADER_PAYLOADS.join("\n"),
});

const scopes = ref<ScopeInfo[]>([]);
const status = ref<SimStatus>({ running: false, sent: 0, seeds: 0 });
const log = ref<SentRecord[]>([]);
const choosing = ref(false);

const running = computed(() => status.value.running);
const hasScope = computed(() => form.scopeId !== undefined);

const lines = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

const payloadCount = computed(() => lines(form.payloadsText).length);
const headerCount = computed(() => lines(form.headerPayloadsText).length);

/** The status line next to the title. */
const stateDetail = computed(() => {
  if (!running.value) {
    return status.value.sent > 0 ? `${status.value.sent} sent` : "";
  }
  const parts: string[] = [];
  if (form.stopMode === "requests") {
    parts.push(`${status.value.sent} of ${form.stopCount} sent`);
  } else {
    parts.push(`${status.value.sent} sent`);
  }
  parts.push(`${status.value.seeds} to copy from`);
  return parts.join(" · ");
});

async function persist() {
  const stored: Stored = {
    scopeId: form.scopeId,
    targets: { ...form.targets },
    delaySec: form.delaySec,
    jitterSec: form.jitterSec,
    stopMode: form.stopMode,
    stopCount: form.stopCount,
    stopMinutes: form.stopMinutes,
    stopTime: form.stopTime,
    seedLimit: form.seedLimit,
    payloadsText: form.payloadsText,
    headerPayloadsText: form.headerPayloadsText,
  };
  await sdk.storage.set(stored);
}

/** "HH:MM" today; if that moment has passed, the same time tomorrow. */
function resolveClock(hhmm: string): number {
  const [h, m] = hhmm.split(":").map((part) => Number(part));
  const at = new Date();
  at.setHours(h ?? 0, m ?? 0, 0, 0);
  if (at.getTime() <= Date.now()) {
    at.setDate(at.getDate() + 1);
  }
  return at.getTime();
}

function buildStop(): Stop {
  if (form.stopMode === "duration") {
    return { mode: "duration", ms: Math.round(form.stopMinutes * 60_000) };
  }
  if (form.stopMode === "time") {
    return { mode: "time", atMs: resolveClock(form.stopTime) };
  }
  return { mode: "requests", count: form.stopCount };
}

function buildConfig(scopeId: string) {
  return {
    scopeId,
    targets: (Object.keys(form.targets) as Target[]).filter(
      (key) => form.targets[key],
    ),
    delayMs: Math.round(form.delaySec * 1000),
    jitterMs: Math.round(form.jitterSec * 1000),
    stop: buildStop(),
    seedLimit: form.seedLimit,
    payloads: lines(form.payloadsText),
    headerPayloads: lines(form.headerPayloadsText),
  };
}

async function onToggle() {
  if (running.value) {
    const result = await sdk.backend.stop();
    if (result.kind === "Ok") {
      status.value = result.value;
    }
    return;
  }
  if (form.scopeId === undefined) {
    sdk.window.showToast("Choose a scope first", { variant: "warning" });
    return;
  }
  await persist();
  const result = await sdk.backend.start(buildConfig(form.scopeId));
  if (result.kind === "Error") {
    sdk.window.showToast(result.error, { variant: "error" });
    return;
  }
  status.value = result.value;
  sdk.window.showToast("Simulation started", { variant: "success" });
}

function resetPayloads() {
  form.payloadsText = DEFAULT_PAYLOADS.join("\n");
  form.headerPayloadsText = DEFAULT_HEADER_PAYLOADS.join("\n");
}

function clearList() {
  log.value = [];
}

function num(event: Event, min: number, max: number, fallback: number) {
  const input = event.target as HTMLInputElement;
  const typed = Number(input.value);
  const value = Number.isFinite(typed)
    ? Math.min(Math.max(typed, min), max)
    : fallback;
  input.value = String(value);
  return value;
}

function statusClass(record: SentRecord) {
  if (record.error !== undefined) {
    return "text-fg-danger";
  }
  const code = record.status ?? 0;
  if (code >= 500) {
    return "text-fg-danger";
  }
  if (code >= 400) {
    return "text-fg-warn";
  }
  return "text-fg-success";
}

function formatTime(ts: number) {
  return new Date(ts).toLocaleTimeString();
}

onMounted(async () => {
  const scopeResult = await sdk.backend.listScopes();
  if (scopeResult.kind === "Ok") {
    scopes.value = scopeResult.value;
  }

  const saved = sdk.storage.get();
  if (saved !== null && typeof saved === "object" && !Array.isArray(saved)) {
    const stored = saved as Stored;
    if (stored.targets !== undefined) {
      Object.assign(form.targets, stored.targets);
    }
    const { targets: _t, ...rest } = stored;
    Object.assign(form, rest);
    // A saved scope that no longer exists must not look chosen.
    if (
      form.scopeId !== undefined &&
      !scopes.value.some((scope) => scope.id === form.scopeId)
    ) {
      form.scopeId = undefined;
    }
  }

  const statusResult = await sdk.backend.getStatus();
  if (statusResult.kind === "Ok") {
    status.value = statusResult.value;
  }

  sdk.backend.onEvent("smt:status", (next) => {
    status.value = next;
  });
  sdk.backend.onEvent("smt:sent", (record) => {
    log.value.unshift(record);
    if (log.value.length > 300) {
      log.value.pop();
    }
  });
  sdk.backend.onEvent("smt:log", (line) => {
    const variant =
      line.level === "error"
        ? "error"
        : line.level === "warn"
          ? "warning"
          : "info";
    sdk.window.showToast(line.message, { variant });
  });
});
</script>

<template>
  <div class="h-full flex flex-col gap-3 p-3" data-testid="smt">
    <header class="flex items-center gap-3 px-3 py-2 rounded bg-surface-raised">
      <h1 class="font-bold">Simulate Manual Testing</h1>
      <span class="flex-1"></span>
      <span class="flex items-center gap-2 text-fg-muted">
        <span
          class="w-2 h-2 rounded-full"
          :class="running ? 'bg-surface-success' : 'bg-surface-disabled'"
          aria-hidden="true"
        ></span>
        <span data-testid="state">{{ running ? "Running" : "Stopped" }}</span>
        <span v-if="stateDetail">· {{ stateDetail }}</span>
      </span>
    </header>

    <div class="flex-1 flex gap-4 min-h-0">
      <aside
        class="w-72 shrink-0 pr-4 border-r border-line-subtle flex flex-col gap-5 min-h-0 overflow-y-auto"
        aria-label="Settings"
        data-testid="settings"
      >
        <template v-if="!choosing">
          <section class="flex flex-col gap-2">
            <h2 class="text-caption font-bold uppercase text-fg-muted">
              Scope
            </h2>
            <label
              class="flex flex-col gap-1"
              title="Every request stays inside this Caido scope. Required"
            >
              Send only to
              <select
                v-model="form.scopeId"
                class="px-2 py-1 rounded bg-surface-subtle border"
                :class="hasScope ? 'border-line-subtle' : 'border-line-warn'"
                :disabled="running"
                data-testid="scope"
              >
                <option :value="undefined" disabled>Choose a scope</option>
                <option
                  v-for="scope in scopes"
                  :key="scope.id"
                  :value="scope.id"
                >
                  {{ scope.name }}
                </option>
              </select>
            </label>
            <span
              v-if="!hasScope"
              class="text-caption text-fg-warn"
              data-testid="no-scope"
            >
              No scope yet. Create one in Caido's Scope page first: without one,
              every host counts as in scope.
            </span>
            <label
              class="flex items-center justify-between gap-2"
              title="How far back in HTTP History to look for requests to copy"
            >
              Copy from the last
              <span class="flex items-center gap-1">
                <input
                  type="number"
                  min="1"
                  max="2000"
                  class="w-16 px-2 py-0.5 rounded bg-surface-subtle border border-line-subtle"
                  :value="form.seedLimit"
                  :disabled="running"
                  data-testid="seed-limit"
                  @change="form.seedLimit = num($event, 1, 2000, 300)"
                />
                requests
              </span>
            </label>
          </section>

          <section class="flex flex-col gap-2">
            <h2 class="text-caption font-bold uppercase text-fg-muted">
              Change
            </h2>
            <div
              v-for="target in TARGETS"
              :key="target.key"
              class="flex items-center justify-between gap-2"
              :title="target.tip"
            >
              {{ target.label }}
              <Switch
                v-model="form.targets[target.key]"
                :label="target.label"
                :options="ON_OFF"
                :testid="`target-${target.key}`"
              />
            </div>
            <button
              type="button"
              class="flex items-center justify-between px-2 py-1.5 rounded border border-line-subtle cursor-pointer hover:bg-surface-hover"
              title="The strings each request is changed to carry"
              data-testid="payloads-button"
              @click="choosing = true"
            >
              <span>Payloads…</span>
              <span class="text-fg-secondary"
                >{{ payloadCount }} + {{ headerCount }} headers
                <i class="fas fa-chevron-right"></i
              ></span>
            </button>
          </section>

          <section class="flex flex-col gap-2">
            <h2 class="text-caption font-bold uppercase text-fg-muted">Pace</h2>
            <label
              class="flex items-center justify-between gap-2"
              title="The base wait between two requests"
            >
              Delay
              <span class="flex items-center gap-1">
                <input
                  type="number"
                  min="0.25"
                  max="3600"
                  step="0.5"
                  class="w-16 px-2 py-0.5 rounded bg-surface-subtle border border-line-subtle"
                  :value="form.delaySec"
                  :disabled="running"
                  data-testid="delay"
                  @change="form.delaySec = num($event, 0.25, 3600, 5)"
                />
                seconds
              </span>
            </label>
            <label
              class="flex items-center justify-between gap-2"
              title="A random amount added to or taken from the delay, so the timing looks like a person working"
            >
              Jitter
              <span class="flex items-center gap-1">
                ±
                <input
                  type="number"
                  min="0"
                  max="3600"
                  step="0.5"
                  class="w-16 px-2 py-0.5 rounded bg-surface-subtle border border-line-subtle"
                  :value="form.jitterSec"
                  :disabled="running"
                  data-testid="jitter"
                  @change="form.jitterSec = num($event, 0, 3600, 3)"
                />
                seconds
              </span>
            </label>
            <div class="flex items-center justify-between gap-2">
              Stop
              <Switch
                v-model="form.stopMode"
                label="When to stop"
                :options="STOP_MODES"
                testid="stop-mode"
              />
            </div>
            <label
              v-if="form.stopMode === 'requests'"
              class="flex items-center justify-end gap-1"
              title="The run stops by itself after this many requests"
            >
              <input
                type="number"
                min="1"
                max="5000"
                class="w-16 px-2 py-0.5 rounded bg-surface-subtle border border-line-subtle"
                :value="form.stopCount"
                :disabled="running"
                data-testid="stop-count"
                @change="form.stopCount = num($event, 1, 5000, 200)"
              />
              requests
            </label>
            <label
              v-else-if="form.stopMode === 'duration'"
              class="flex items-center justify-end gap-1"
              title="The run stops after this much time"
            >
              <input
                type="number"
                min="1"
                max="1440"
                class="w-16 px-2 py-0.5 rounded bg-surface-subtle border border-line-subtle"
                :value="form.stopMinutes"
                :disabled="running"
                data-testid="stop-minutes"
                @change="form.stopMinutes = num($event, 1, 1440, 30)"
              />
              minutes
            </label>
            <label
              v-else
              class="flex items-center justify-end gap-1"
              title="The run stops at this time of day"
            >
              <input
                v-model="form.stopTime"
                type="time"
                class="px-2 py-0.5 rounded bg-surface-subtle border border-line-subtle"
                :disabled="running"
                data-testid="stop-time"
              />
              today
            </label>
          </section>

          <p
            class="text-caption text-fg-muted pt-3 border-t border-line-subtle"
          >
            Each request is a copy of one in HTTP History with one value
            changed. Responses are not checked. A run stops when you switch
            projects.
          </p>
        </template>

        <div
          v-else
          class="flex-1 flex flex-col gap-3 min-h-0"
          data-testid="payloads"
        >
          <button
            type="button"
            class="self-start cursor-pointer text-fg-secondary"
            data-testid="payloads-back"
            @click="choosing = false"
          >
            <i class="fas fa-chevron-left"></i> Settings
          </button>
          <div class="flex items-baseline justify-between">
            <h2 class="text-heading font-bold">Payloads</h2>
            <button
              type="button"
              class="underline cursor-pointer text-fg-muted"
              data-testid="payloads-reset"
              @click="resetPayloads"
            >
              Reset to defaults
            </button>
          </div>
          <span class="text-caption text-fg-muted">
            One per line. Each request gets one, picked at random. Headers have
            their own list, because strings like path traversal belong in a URL,
            not in <span class="font-mono">X-Forwarded-For</span>.
          </span>
          <label class="flex-1 min-h-0 flex flex-col gap-1">
            <span class="text-caption font-bold uppercase text-fg-muted">
              Query, body and path — {{ payloadCount }}
            </span>
            <textarea
              v-model="form.payloadsText"
              spellcheck="false"
              class="flex-1 min-h-0 resize-none px-2 py-1 rounded bg-surface-subtle border border-line-subtle font-mono text-caption"
              data-testid="payloads-text"
            ></textarea>
          </label>
          <label class="flex-1 min-h-0 flex flex-col gap-1">
            <span class="text-caption font-bold uppercase text-fg-muted">
              Headers — {{ headerCount }}
            </span>
            <textarea
              v-model="form.headerPayloadsText"
              spellcheck="false"
              class="flex-1 min-h-0 resize-none px-2 py-1 rounded bg-surface-subtle border border-line-subtle font-mono text-caption"
              data-testid="header-payloads-text"
            ></textarea>
          </label>
        </div>
      </aside>

      <section
        class="flex-1 min-w-0 min-h-0 flex flex-col gap-2"
        aria-label="Sent requests"
      >
        <h2 class="text-caption font-bold uppercase text-fg-muted">
          Sent requests
        </h2>
        <div
          class="flex-1 min-h-0 overflow-auto rounded border border-line-subtle"
        >
          <table
            v-if="log.length > 0"
            class="w-full text-caption"
            data-testid="sent-table"
          >
            <thead class="text-fg-muted">
              <tr class="text-left">
                <th class="px-2 py-1 font-medium w-20">Time</th>
                <th class="px-2 py-1 font-medium">Request</th>
                <th class="px-2 py-1 font-medium w-40">Changed</th>
                <th class="px-2 py-1 font-medium w-56">Payload</th>
                <th class="px-2 py-1 font-medium w-14 text-right">Status</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="record in log"
                :key="record.seq"
                class="border-t border-line-subtle"
              >
                <td class="px-2 py-1 text-fg-muted">
                  {{ formatTime(record.ts) }}
                </td>
                <td class="px-2 py-1 font-mono truncate max-w-0">
                  <span class="text-fg-secondary">{{ record.method }}</span>
                  {{ record.url }}
                </td>
                <td class="px-2 py-1 truncate max-w-0">
                  <span class="text-fg-muted">{{ record.target }}</span>
                  {{ record.param }}
                </td>
                <td class="px-2 py-1 font-mono truncate max-w-0">
                  {{ record.payload }}
                </td>
                <td class="px-2 py-1 text-right" :class="statusClass(record)">
                  {{
                    record.error !== undefined ? "ERR" : (record.status ?? "—")
                  }}
                </td>
              </tr>
            </tbody>
          </table>
          <p
            v-else
            class="p-10 text-center text-fg-muted"
            data-testid="sent-empty"
          >
            Nothing sent yet. Choose a scope, browse the site through Caido so
            HTTP History has requests, then press Start.
          </p>
        </div>
      </section>
    </div>

    <footer class="flex items-center gap-3 pt-3 border-t border-line-subtle">
      <span class="flex-1 text-caption text-fg-muted">
        These are real attack payloads. Use this only on systems you are allowed
        to test.
      </span>
      <Button
        label="Clear list"
        size="small"
        severity="secondary"
        outlined
        :disabled="log.length === 0"
        data-testid="clear"
        @click="clearList"
      />
      <Button
        :label="running ? 'Stop' : 'Start'"
        :icon="running ? 'fas fa-stop' : 'fas fa-play'"
        :severity="running ? 'danger' : 'primary'"
        size="small"
        :disabled="!running && !hasScope"
        data-testid="toggle"
        @click="onToggle"
      />
    </footer>
  </div>
</template>
