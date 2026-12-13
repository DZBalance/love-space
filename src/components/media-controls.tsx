"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Expand, Pause, Play, Volume2, VolumeX, X } from "lucide-react";

export function Music({ src }: { src: string }) {
  const player = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  return <div className="music-control"><audio ref={player} src={src} loop preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
    <button type="button" className="icon-button" aria-label={playing ? "暂停背景音乐" : "播放背景音乐"} aria-pressed={playing} onClick={() => {
      const audio = player.current;
      if (audio?.paused) void audio.play().catch(() => setPlaying(false)); else audio?.pause();
    }}>{playing ? <Volume2 size={17} /> : <VolumeX size={17} />}</button>
  </div>;
}

export function Gallery({ photos }: { photos: { src: string; name: string }[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing || photos.length < 2) return;
    const timer = window.setInterval(() => setSelected((index) => (index + 1) % photos.length), 3500);
    return () => clearInterval(timer);
  }, [playing, photos.length]);
  const move = (amount: number) => setSelected((index) => (index + amount + photos.length) % photos.length);
  const open = (index: number, autoplay = false) => { setSelected(index); setPlaying(autoplay); dialog.current?.showModal(); };
  if (!photos.length) return null;
  return <div className="gallery">
    {photos.length > 1 && <button type="button" className="button subtle" onClick={() => open(0, true)}><Play size={15} /> 幻灯片</button>}
    <div className="gallery-grid">{photos.map((photo, index) => <button className="gallery-photo" type="button" key={photo.src} aria-label={"放大 " + photo.name} onClick={() => open(index)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo.src} alt={photo.name} loading="lazy" /><Expand size={18} aria-hidden />
    </button>)}</div>
    <dialog ref={dialog} aria-label="照片预览" onClose={() => setPlaying(false)} onKeyDown={(event) => {
      if (event.key === "ArrowLeft") move(-1);
      if (event.key === "ArrowRight") move(1);
    }}>
      <div className="lightbox-tools">{photos.length > 1 && <>
        <button type="button" className="icon-button" aria-label="上一张" onClick={() => move(-1)}><ArrowLeft size={19} /></button>
        <button type="button" className="icon-button" aria-label={playing ? "暂停幻灯片" : "播放幻灯片"} onClick={() => setPlaying(!playing)}>{playing ? <Pause size={18} /> : <Play size={18} />}</button>
        <button type="button" className="icon-button" aria-label="下一张" onClick={() => move(1)}><ArrowRight size={19} /></button>
      </>}<button type="button" className="icon-button" aria-label="关闭预览" onClick={() => dialog.current?.close()}><X size={19} /></button></div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="lightbox-image" src={photos[selected].src} alt={photos[selected].name} />
      <p>{photos[selected].name} · {selected + 1} / {photos.length}</p>
    </dialog>
  </div>;
}
