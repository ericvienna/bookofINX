const REGISTRY = "0x8004a169fb4a3325136eb29fa0ceb6d2e539a432";
const AGENT_ID = 65872;
const RPCS = [
  "https://cloudflare-eth.com",
  "https://ethereum.publicnode.com",
  "https://1rpc.io/eth",
];

function pad64(hex) {
  return hex.replace(/^0x/, "").padStart(64, "0");
}

function encodeGetMetadata(agentId, key) {
  const keyBytes = new TextEncoder().encode(key);
  let data = "0xcb4799f2" + pad64(agentId.toString(16)) + pad64("40");
  data += pad64(keyBytes.length.toString(16));
  let hex = [...keyBytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  while (hex.length % 64) hex += "0";
  return data + hex;
}

function decodeBytes(hex) {
  if (!hex || hex === "0x") return new Uint8Array();
  const raw = hex.startsWith("0x") ? hex.slice(2) : hex;
  if (raw.length < 128) return new Uint8Array();
  const len = Number.parseInt(raw.slice(64, 128), 16);
  const body = raw.slice(128, 128 + len * 2);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) out[i] = Number.parseInt(body.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function decodeString(hex) {
  return new TextDecoder().decode(decodeBytes(hex));
}

async function rpcCall(method, params) {
  if (method !== "eth_call") {
    throw new Error("Only read-only eth_call is allowed");
  }
  let lastError = null;
  for (const url of RPCS) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error(`RPC ${response.status}`);
      const json = await response.json();
      if (json.error) throw new Error(json.error.message || "RPC error");
      return json.result;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error("No public RPC answered");
}

async function ethCall(data) {
  return rpcCall("eth_call", [{ to: REGISTRY, data }, "latest"]);
}

export async function readBatchSeals() {
  const keys = [];
  for (let i = 1; i <= 12; i += 1) {
    keys.push(`ronin.log.batch.${String(i).padStart(3, "0")}`);
  }

  const found = [];
  for (const key of keys) {
    const result = await ethCall(encodeGetMetadata(AGENT_ID, key));
    const bytes = decodeBytes(result);
    if (bytes.length) {
      found.push({ key, value: new TextDecoder().decode(bytes) });
    }
  }

  try {
    const uriHex = await ethCall("0xc87b56dd" + pad64(AGENT_ID.toString(16)));
    const uri = decodeString(uriHex);
    if (uri.includes("ronin.log.batch.")) {
      found.push({ key: "tokenURI", value: "Registration file mentions a batch key." });
    }
  } catch {
    // tokenURI is extra; metadata keys are the seal check.
  }

  return found;
}

export { AGENT_ID, REGISTRY };
