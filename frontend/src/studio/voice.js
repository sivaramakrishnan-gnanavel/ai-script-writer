import { callAI } from "./model";
function toast(t) {
  const d = document.createElement("div");
  d.className = "toast";
  d.textContent = t;
  document.body.append(d);
  setTimeout(() => d.remove(), 2200);
}
function listenOnce(btn, cb) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    toast("Voice input needs Chrome or Safari");
    return;
  }
  if (btn && btn._r) {
    btn._r.stop();
    return;
  }
  const r = new SR();
  r.lang = "en-US";
  r.interimResults = false;
  r.continuous = false;
  if (btn) {
    btn._r = r;
    btn.classList.add("listen");
  }
  r.onresult = (e) => cb(e.results[0][0].transcript.trim());
  r.onend = r.onerror = () => {
    if (btn) {
      btn._r = null;
      btn.classList.remove("listen");
    }
  };
  r.start();
}
async function voiceApply(cmd, txt) {
  const c = cmd.toLowerCase().replace(/[.!]$/, "");
  let m;
  if (/^(delete|remove)( this| the)?( line)?$/.test(c)) return "__del__";
  if ((m = c.match(/^(?:replace|change) (.+?) (?:with|to) (.+)$/))) {
    const re = new RegExp(m[1].replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    return txt.replace(re, () => m[2]);
  }
  if ((m = c.match(/^(?:add|append)\s+(.+)$/)))
    return txt.replace(/\s*$/, " ") + m[1];
  if (/short|trim|crisp|tighter/.test(c))
    return (await callAI("shorten", txt))[0];
  if (/fix|correct|grammar|spelling/.test(c))
    return (await callAI("fix", txt))[0];
  if (/improve|better|polish/.test(c)) return (await callAI("improve", txt))[0];
  if (/soft|quiet|whisper/.test(c)) return "(softly) " + txt;
  if (/angry|loud|shout/.test(c)) return "(angrily) " + txt;
  return cmd;
}

export { listenOnce, voiceApply, toast };
