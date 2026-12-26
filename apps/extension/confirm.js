const q = new URLSearchParams(location.search);
// A plain question (like turning on Bypass) is shown as it is; a step reads "The AI wants to ...".
const plain = q.get("plain") === "1";
document.getElementById("what").textContent = plain ? q.get("what") : `The AI wants to ${q.get("what")}`;
document.getElementById("site").textContent = plain ? q.get("site") : `On ${q.get("site")}`;
const answer = (allow) => chrome.runtime.sendMessage({ from: "confirm", id: q.get("id"), allow }).finally(() => window.close());
document.getElementById("allow").onclick = () => answer(true);
document.getElementById("deny").onclick = () => answer(false);
