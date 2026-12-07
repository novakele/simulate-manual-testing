<script setup lang="ts">
import Button from "primevue/button";
import Card from "primevue/card";
import Checkbox from "primevue/checkbox";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import InputNumber from "primevue/inputnumber";
import Message from "primevue/message";
import Select from "primevue/select";
import Tag from "primevue/tag";
import Textarea from "primevue/textarea";
import type { ScopeInfo, SentRecord, SimStatus, Target } from "shared";
import { computed, onMounted, reactive, ref } from "vue";

import { useSDK } from "@/plugins/sdk";

const sdk = useSDK();

const TARGETS: { value: Target; label: string }[] = [
  { value: "query", label: "Query params" },
  { value: "body", label: "Body params" },
  { value: "path", label: "URL path" },
  { value: "headers", label: "Headers" },
];

const DEFAULT_PAYLOADS = [
  "'",
  '"',
  "' OR '1'='1",
  "<script>alert(1)</" + "script>",
  '"><img src=x onerror=alert(1)>',
  "../../../../etc/passwd",
  "..%2f..%2f..%2fetc%2fpasswd",
  "${7*7}",
  "{{7*7}}",
  "|id",
  ";id",
  "`id`",
  "' AND SLEEP(5)-- -",
  "<svg onload=alert(1)>",
  "%00",
].join("\n");

type StoredConfig = {
  scopeId?: string;
  targets: Target[];
  intervalMinSec: number;
  intervalMaxSec: number;
  maxRequests: number;
  seedLimit: number;
  payloadsText: string;
};

type Storage = { config: StoredConfig };

const form = reactive<StoredConfig>({
  scopeId: undefined,
  targets: ["query", "body", "path", "headers"],
  intervalMinSec: 2,
  intervalMaxSec: 8,
  maxRequests: 200,
  seedLimit: 300,
  payloadsText: DEFAULT_PAYLOADS,
});

const scopes = ref<ScopeInfo[]>([]);
const status = ref<SimStatus>({ running: false, sent: 0, seeds: 0 });
const log = ref<SentRecord[]>([]);

const running = computed(() => status.value.running);

const scopeOptions = computed(() => [
  { label: "Current scope", value: undefined },
  ...scopes.value.map((scope) => ({ label: scope.name, value: scope.id })),
]);

async function persist() {
  await sdk.storage.set<Storage>({ config: { ...form } });
}

function buildConfig() {
  const payloads = form.payloadsText
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  return {
    scopeId: form.scopeId,
    targets: form.targets,
    intervalMinMs: Math.round(form.intervalMinSec * 1000),
    intervalMaxMs: Math.round(form.intervalMaxSec * 1000),
    maxRequests: form.maxRequests,
    seedLimit: form.seedLimit,
    payloads,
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

  await persist();
  const result = await sdk.backend.start(buildConfig());
  if (result.kind === "Error") {
    sdk.window.showToast(result.error, { variant: "error" });
    return;
  }
  status.value = result.value;
  sdk.window.showToast("Simulation started", { variant: "success" });
}

function statusSeverity(record: SentRecord) {
  if (record.error !== undefined) {
    return "danger";
  }
  const code = record.status ?? 0;
  if (code >= 500) {
    return "danger";
  }
  if (code >= 400) {
    return "warn";
  }
  return "success";
}

function formatTime(ts: number) {
  return new Date(ts).toLocaleTimeString();
}

onMounted(async () => {
  const scopeResult = await sdk.backend.listScopes();
  if (scopeResult.kind === "Ok") {
    scopes.value = scopeResult.value;
  }

  const stored = sdk.storage.get();
  if (
    stored !== null &&
    typeof stored === "object" &&
    !Array.isArray(stored) &&
    "config" in stored
  ) {
    Object.assign(form, stored.config);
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
  <div class="h-full flex flex-col gap-3 p-3">
    <Message severity="warn" :closable="false">
      Sends attack-shaped probes to <strong>in-scope</strong> targets only, at
      irregular intervals, to mimic manual testing. Responses are not analysed.
      Use only against systems you are authorized to test.
    </Message>

    <div class="flex gap-3 flex-1 min-h-0">
      <!-- Configuration -->
      <Card
        class="w-96 shrink-0"
        :pt="{
          body: { class: 'h-full' },
          content: { class: 'h-full flex flex-col gap-4 overflow-auto' },
        }"
      >
        <template #title>Configuration</template>
        <template #content>
          <div class="flex flex-col gap-1">
            <label class="text-caption">Scope</label>
            <Select
              v-model="form.scopeId"
              :options="scopeOptions"
              option-label="label"
              option-value="value"
              :disabled="running"
            />
          </div>

          <div class="flex flex-col gap-2">
            <label class="text-caption">Inject into</label>
            <div
              v-for="target in TARGETS"
              :key="target.value"
              class="flex items-center gap-2"
            >
              <Checkbox
                v-model="form.targets"
                :input-id="target.value"
                :value="target.value"
                :disabled="running"
              />
              <label :for="target.value" class="text-caption">{{
                target.label
              }}</label>
            </div>
          </div>

          <div class="flex gap-3">
            <div class="flex flex-col gap-1 flex-1">
              <label class="text-caption">Min delay (s)</label>
              <InputNumber
                v-model="form.intervalMinSec"
                :min="0.25"
                :max-fraction-digits="2"
                :disabled="running"
              />
            </div>
            <div class="flex flex-col gap-1 flex-1">
              <label class="text-caption">Max delay (s)</label>
              <InputNumber
                v-model="form.intervalMaxSec"
                :min="0.25"
                :max-fraction-digits="2"
                :disabled="running"
              />
            </div>
          </div>

          <div class="flex gap-3">
            <div class="flex flex-col gap-1 flex-1">
              <label class="text-caption">Request cap</label>
              <InputNumber
                v-model="form.maxRequests"
                :min="1"
                :max="5000"
                :disabled="running"
              />
            </div>
            <div class="flex flex-col gap-1 flex-1">
              <label class="text-caption">Seed limit</label>
              <InputNumber
                v-model="form.seedLimit"
                :min="1"
                :max="2000"
                :disabled="running"
              />
            </div>
          </div>

          <div class="flex flex-col gap-1">
            <label class="text-caption">Payloads (one per line)</label>
            <Textarea
              v-model="form.payloadsText"
              :rows="8"
              :disabled="running"
              class="font-mono text-caption"
            />
          </div>

          <Button
            :label="running ? 'Stop' : 'Start'"
            :icon="running ? 'fas fa-stop' : 'fas fa-play'"
            :severity="running ? 'danger' : 'primary'"
            @click="onToggle"
          />
        </template>
      </Card>

      <!-- Activity -->
      <Card
        class="flex-1 min-w-0"
        :pt="{
          body: { class: 'h-full p-0' },
          content: { class: 'h-full flex flex-col' },
        }"
      >
        <template #content>
          <div class="flex items-center gap-4 p-3 border-b border-line-subtle">
            <Tag
              :value="running ? 'Running' : 'Stopped'"
              :severity="running ? 'success' : 'secondary'"
            />
            <span class="text-caption"
              >Sent: <strong>{{ status.sent }}</strong></span
            >
            <span class="text-caption"
              >Seeds: <strong>{{ status.seeds }}</strong></span
            >
          </div>

          <DataTable
            :value="log"
            striped-rows
            size="small"
            scrollable
            scroll-height="flex"
            class="flex-1 min-h-0"
          >
            <template #empty>
              <div class="p-6 text-center text-caption opacity-70">
                <i class="fas fa-wave-square mb-2 block text-title"></i>
                No requests sent yet.
              </div>
            </template>
            <Column field="seq" header="#" />
            <Column header="Time">
              <template #body="{ data }">{{ formatTime(data.ts) }}</template>
            </Column>
            <Column field="method" header="Method" />
            <Column header="URL">
              <template #body="{ data }">
                <span class="font-mono text-caption break-all">{{
                  data.url
                }}</span>
              </template>
            </Column>
            <Column field="target" header="Target" />
            <Column field="param" header="Param" />
            <Column header="Payload">
              <template #body="{ data }">
                <span class="font-mono text-caption break-all">{{
                  data.payload
                }}</span>
              </template>
            </Column>
            <Column header="Result">
              <template #body="{ data }">
                <Tag
                  :value="
                    data.error !== undefined
                      ? 'ERR'
                      : String(data.status ?? '-')
                  "
                  :severity="statusSeverity(data)"
                />
              </template>
            </Column>
          </DataTable>
        </template>
      </Card>
    </div>
  </div>
</template>
