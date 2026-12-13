"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";

export function Recorder({ onRecorded, disabled }: { onRecorded: (file: File) => void; disabled: boolean }) {
  const device = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const active = useRef(true);
  const [state, setState] = useState<"idle" | "opening" | "recording">("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      if (recorder.current?.state === "recording") recorder.current.stop();
      device.current?.getTracks().forEach((track) => track.stop());
      window.clearTimeout(timer.current);
    };
  }, []);

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("当前浏览器无法录音。请使用 HTTPS 或本机地址，也可以上传已有音频。");
      return;
    }
    setError("");
    setState("opening");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!active.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      device.current = stream;
      const options = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((item) => MediaRecorder.isTypeSupported(item));
      const capture = new MediaRecorder(stream, options ? { mimeType: options } : undefined);
      const parts: Blob[] = [];
      capture.ondataavailable = (event) => { if (event.data.size > 0) parts.push(event.data); };
      capture.onstop = () => {
        window.clearTimeout(timer.current);
        stream.getTracks().forEach((track) => track.stop());
        if (!active.current) return;
        const format = capture.mimeType.split(";")[0];
        const extension = format === "audio/mp4" ? "m4a" : format === "audio/ogg" ? "ogg" : "webm";
        if (parts.length) onRecorded(new File(parts, "录音-" + Date.now() + "." + extension, { type: format }));
        else setError("未收到音频，请重新录制。");
        setState("idle");
      };
      recorder.current = capture;
      capture.start();
      timer.current = window.setTimeout(() => {
        if (capture.state === "recording") capture.stop();
      }, 600_000);
      setState("recording");
    } catch {
      device.current?.getTracks().forEach((track) => track.stop());
      if (active.current) { setError("无法使用麦克风，请检查浏览器权限。"); setState("idle"); }
    }
  }

  return <div className="recorder">
    {state === "recording" ? <button className="button danger" type="button" onClick={() => recorder.current?.stop()}><Square size={15} /> 停止录音</button>
      : <button className="button subtle" type="button" disabled={disabled || state === "opening"} onClick={start}><Mic size={15} /> 浏览器录音</button>}
    {state === "recording" && <p role="status">录音中，最长 10 分钟。</p>}
    {error && <p className="feedback error" role="alert">{error}</p>}
  </div>;
}
