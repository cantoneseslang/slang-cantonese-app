#!/usr/bin/env node
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = resolve(root, "voices/slang");
const apiKey = process.env.MINIMAX_API_KEY;
const groupId = process.env.MINIMAX_GROUP_ID;
const base = (process.env.MINIMAX_API_BASE ?? "https://api.minimax.io").replace(/\/$/, "");
const SLANG = "moss_audio_e2079268-b1a1-11f1-ac4a-de88e9c22e4a";

const DIGIT_HANZI = {
  1: "一",
  2: "二",
  3: "三",
  4: "四",
  5: "五",
  6: "六",
  7: "七",
  8: "八",
  9: "九",
  10: "十"
};

const WORDS = [
  [1, "si1", "詩"], [1, "si2", "史"], [1, "si3", "試"], [1, "si4", "時"], [1, "si5", "市"], [1, "si6", "事"],
  [2, "fu1", "夫"], [2, "fu2", "苦"], [2, "fu3", "富"], [2, "fu4", "乎"], [2, "fu5", "婦"], [2, "fu6", "父"],
  [3, "saam1", "3"], [3, "gau2", "9"], [3, "sei3", "4"], [3, "tung4", "同"], [3, "ng5", "5"], [3, "ji6", "2"],
  [4, "cat1", "7"], [4, "gau2", "9"], [4, "baat3", "8"], [4, "tung4", "同"], [4, "ng5", "5"], [4, "luk6", "6"],
  [5, "hoeng1", "香"], [5, "gong2", "港"], [5, "goek3", "腳"], [5, "m4", "唔"], [5, "mei5", "美"], [5, "lai6", "麗"],
  [6, "fung1", "風"], [6, "seoi2", "水"], [6, "dou3", "到"], [6, "si4", "時"], [6, "ngo5", "我"], [6, "seon6", "順"]
];

function speakText(chinese) {
  return DIGIT_HANZI[chinese] || chinese;
}

async function t2a(text) {
  const url = new URL("/v1/t2a_v2", `${base}/`);
  if (groupId) {
    url.searchParams.set("GroupId", groupId);
  }
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: "speech-02-hd",
      text,
      stream: false,
      voice_setting: {
        voice_id: SLANG,
        speed: 1.05,
        vol: 1,
        pitch: 0
      },
      voice_modify: { pitch: 10, intensity: 12, timbre: -10 },
      audio_setting: { sample_rate: 32000, bitrate: 128000, format: "mp3", channel: 1 },
      language_boost: "Chinese,Yue"
    })
  });
  const payload = await response.json();
  if (!response.ok || payload?.base_resp?.status_code) {
    throw new Error(JSON.stringify(payload, null, 2));
  }
  const hex = payload?.data?.audio;
  if (typeof hex !== "string" || hex.length === 0) {
    throw new Error("No audio hex");
  }
  return Buffer.from(hex, "hex");
}

if (!apiKey) {
  console.error("Set MINIMAX_API_KEY first.");
  process.exit(1);
}

await mkdir(outDir, { recursive: true });
for (const [group, jyutping, chinese] of WORDS) {
  const text = speakText(chinese);
  const dest = resolve(outDir, `p${group}-${jyutping}.mp3`);
  const buf = await t2a(text);
  await writeFile(dest, buf);
  console.log(`ok p${group} ${jyutping} ${text} ${buf.length}`);
  await new Promise((resolveWait) => setTimeout(resolveWait, 250));
}
