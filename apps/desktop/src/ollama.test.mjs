import assert from "node:assert/strict";
import test from "node:test";
import { parseRegValue } from "./ollama.mjs";

test("reads a models folder saved for this Windows account", () => {
  const out = "\r\nHKEY_CURRENT_USER\\Environment\r\n    OLLAMA_MODELS    REG_SZ    D:\\AI\\ollama models\r\n\r\n";
  assert.equal(parseRegValue(out, "OLLAMA_MODELS"), "D:\\AI\\ollama models");
  process.env.MOONC_TEST_HOME = "C:\\Users\\shawn";
  assert.equal(parseRegValue("    OLLAMA_MODELS    REG_EXPAND_SZ    %MOONC_TEST_HOME%\\models", "OLLAMA_MODELS"), "C:\\Users\\shawn\\models");
  assert.equal(parseRegValue("ERROR: The system was unable to find the specified registry key or value.", "OLLAMA_MODELS"), undefined);
});
