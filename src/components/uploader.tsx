"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Upload as UploadIcon } from "lucide-react";
import { Upload } from "tus-js-client";
import { Recorder } from "./recorder";

async function result<T>(response: Response) {
  const data = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "服务器暂时无法处理上传。");
  return data;
}

async function uploadFile(file: File, memoryId: string, role: string, allowDownload: boolean, progress: (value: number) => void) {
  const ticket = await result<{ id: string; url: string; local: boolean; token: string; resumable: string | null }>(await fetch("/api/uploads", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ memoryId, name: file.name.slice(0, 150), mime: file.type, bytes: file.size, role, allowDownload })
  }));
  if (ticket.resumable) {
    await new Promise<void>((resolve, reject) => {
      const upload = new Upload(file, {
        endpoint: ticket.resumable!,
        headers: { "x-signature": ticket.token, "x-upsert": "false" },
        chunkSize: 6 * 1024 * 1024,
        retryDelays: [0, 3000, 5000, 10000],
        uploadDataDuringCreation: true,
        removeFingerprintOnSuccess: true,
        storeFingerprintForResuming: false,
        metadata: { bucketName: "love-space-private", objectName: "staging/" + ticket.id, contentType: file.type, cacheControl: "0" },
        onProgress: (sent, total) => progress(Math.floor(sent / total * 100)),
        onError: reject,
        onSuccess: () => resolve()
      });
      upload.start();
    });
  } else {
    const body = ticket.local ? file : new FormData();
    if (body instanceof FormData) {
      body.append("cacheControl", "0");
      body.append("", file);
    }
    const sent = await fetch(ticket.url, {
      method: "PUT", body, headers: ticket.local ? undefined : { "x-upsert": "false" }
    });
    if (!sent.ok) {
      if (ticket.local) await result(sent);
      throw new Error("存储未收到文件（" + sent.status + "）。");
    }
  }
  await result(await fetch("/api/uploads/" + ticket.id, { method: "POST" }));
}

export function Uploader({ memoryId, kind, today, albums = [] }: {
  memoryId?: string; kind?: string; today?: string; albums?: { id: string; title: string }[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [recorded, setRecorded] = useState<File | null>(null);
  const [recordingUrl, setRecordingUrl] = useState("");
  const [role, setRole] = useState(kind === "photo" || kind === "album" ? "picture" : kind === "video" ? "clip" : kind === "audio" ? "sound" : "attachment");
  const batch = !memoryId;
  useEffect(() => {
    if (!recorded) return;
    const url = URL.createObjectURL(recorded);
    setRecordingUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [recorded]);
  const accept = batch || role === "picture" || role === "cover" ? "image/jpeg,image/png,image/webp,image/avif,image/gif" :
    role === "clip" ? "video/mp4,video/webm,video/quicktime,video/ogg" :
      role === "sound" ? "audio/*" : "image/*,audio/*,video/*";
  return <form className="panel form" onSubmit={async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const files = (data.getAll("files") as File[]).filter((file) => file.size);
    if (recorded && (role === "sound" || role === "attachment")) files.push(recorded);
    if (!files.length || files.length > 25) { setErrors(["请选择 1–25 个文件。"]); return; }
    setErrors([]);
    setPending(true);
    const failures = [];
    for (const [index, file] of files.entries()) {
      const status = "(" + (index + 1) + "/" + files.length + ") " + file.name;
      setMessage("正在上传 " + status);
      try {
        let target = memoryId;
        if (!target) {
          const response = await result<{ id: string }>(await fetch("/api/photos/batch", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title: file.name.replace(/\.[^.]+$/, "").slice(0, 120) || "照片",
              visibility: data.get("visibility"), happened_on: data.get("happened_on"), category: data.get("category"),
              tags: data.get("tags"), album_id: data.get("album_id") })
          }));
          target = response.id;
        }
        await uploadFile(file, target, batch ? "picture" : role, data.has("allowDownload"),
          (value) => setMessage("正在上传 " + status + " · " + value + "%"));
      } catch (error) { failures.push(file.name + " · " + (error instanceof Error ? error.message : "无法上传。")); }
    }
    setPending(false);
    setErrors(failures);
    setMessage("上传完成 " + (files.length - failures.length) + " / " + files.length);
    if (!failures.length) { form.reset(); setRecorded(null); }
    router.refresh();
  }}>
    <h2>{batch ? "批量上传照片" : "添加媒体"}</h2>
    <p className="muted">{batch ? "每张照片会建立独立条目，上传后可以分别编辑。失败的条目可在管理中心重试。" : "支持常见图片、视频和语音格式。照片 20 MB，音频 50 MB，视频 200 MB，托管套餐可能设置更低的上限。"}</p>
    <fieldset className="upload-fields" disabled={pending}>
      {batch ? <div className="form-grid">
        <label>权限<select name="visibility" defaultValue="private"><option value="private">私密</option><option value="public">公开</option><option value="password_protected">密码保护</option></select></label>
        <label>拍摄日期<input type="date" name="happened_on" defaultValue={today} required /></label>
        <label>分类<input name="category" maxLength={60} /></label><label>标签（用逗号分隔）<input name="tags" maxLength={600} /></label>
        <label>相册<select name="album_id"><option value="">独立照片</option>{albums.map((album) => <option value={album.id} key={album.id}>{album.title}</option>)}</select></label>
      </div> : <label>媒体用途<select value={role} onChange={(event) => setRole(event.target.value)}><option value="attachment">附件（图片 / 视频 / 音频）</option><option value="picture">照片</option><option value="cover">封面</option><option value="clip">视频</option><option value="sound">音频</option></select></label>}
      {kind === "audio" && (role === "sound" || role === "attachment") && <Recorder onRecorded={setRecorded} disabled={pending} />}
      {recorded && (role === "sound" || role === "attachment") && <div className="player"><p>待上传录音</p><audio src={recordingUrl || undefined} controls /><button type="button" className="button subtle" onClick={() => setRecorded(null)}>丢弃录音</button></div>}
      <label>选取文件<input type="file" name="files" accept={accept} multiple required={!recorded || (role !== "sound" && role !== "attachment")} /></label>
      <label className="check"><input type="checkbox" name="allowDownload" />允许有访问权限的访客下载原文件</label>
      <button className="button primary" type="submit"><UploadIcon size={16} /> {pending ? "正在上传" : "上传文件"}</button>
    </fieldset>
    {message && <p role="status">{message}</p>}
    {errors.length > 0 && <ul role="alert" className="feedback error">{errors.map((error, index) => <li key={index}>{error}</li>)}</ul>}
  </form>;
}
