// src/TeachingTools.js
//
// Classroom overlays that sit above the board without touching its contents:
// a countdown timer and a spotlight that dims everything except one region.
// Neither creates elements or enters undo history.

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Play, Pause, RotateCcw, X } from 'lucide-react';
import './TeachingTools.css';

const PRESET_MINUTES = [1, 2, 5, 10];
const SECONDS_PER_MINUTE = 60;
const TICK_MS = 250;
const ALMOST_DONE_SECONDS = 10;
const CHIME_RELEASE_MS = 1200;

const formatClock = (totalSeconds) => {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const minutes = Math.floor(safe / SECONDS_PER_MINUTE);
  const seconds = safe % SECONDS_PER_MINUTE;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
};

/** Short chime when the countdown reaches zero. */
const playTimerChime = () => {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    const audioContext = new AudioContextClass();
    // Two quick tones read as "finished" rather than as an error beep.
    [880, 1320].forEach((frequency, index) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;

      const startAt = audioContext.currentTime + index * 0.18;
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.25, startAt + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.35);
      oscillator.start(startAt);
      oscillator.stop(startAt + 0.4);
    });
    // Browsers cap the number of live audio contexts; release this one as soon
    // as the chime has finished.
    setTimeout(() => audioContext.close().catch(() => {}), CHIME_RELEASE_MS);
  } catch (error) {
    // Audio is a nicety here; a blocked or unsupported context must not break
    // the timer itself.
    console.warn('Timer chime unavailable:', error);
  }
};

export const ClassroomTimer = ({ onClose }) => {
  const [durationSeconds, setDurationSeconds] = useState(5 * SECONDS_PER_MINUTE);
  const [remainingSeconds, setRemainingSeconds] = useState(5 * SECONDS_PER_MINUTE);
  const [isRunning, setIsRunning] = useState(false);
  // Wall-clock deadline, so the countdown stays accurate even when the tab is
  // throttled and interval callbacks are delayed.
  const deadlineRef = useRef(null);
  const hasChimedRef = useRef(false);

  useEffect(() => {
    if (!isRunning) return undefined;

    deadlineRef.current = Date.now() + remainingSeconds * 1000;
    const interval = setInterval(() => {
      const left = (deadlineRef.current - Date.now()) / 1000;
      if (left <= 0) {
        setRemainingSeconds(0);
        setIsRunning(false);
        if (!hasChimedRef.current) {
          hasChimedRef.current = true;
          playTimerChime();
        }
        return;
      }
      setRemainingSeconds(left);
    }, TICK_MS);

    return () => clearInterval(interval);
    // remainingSeconds is deliberately excluded: including it would restart the
    // interval on every tick and drift the deadline.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRunning]);

  const selectPreset = useCallback((minutes) => {
    const seconds = minutes * SECONDS_PER_MINUTE;
    hasChimedRef.current = false;
    setIsRunning(false);
    setDurationSeconds(seconds);
    setRemainingSeconds(seconds);
  }, []);

  const toggleRunning = useCallback(() => {
    if (remainingSeconds <= 0) return;
    hasChimedRef.current = false;
    setIsRunning((running) => !running);
  }, [remainingSeconds]);

  const reset = useCallback(() => {
    hasChimedRef.current = false;
    setIsRunning(false);
    setRemainingSeconds(durationSeconds);
  }, [durationSeconds]);

  const isFinished = remainingSeconds <= 0;
  const isAlmostDone = !isFinished && remainingSeconds <= ALMOST_DONE_SECONDS;
  const progress = durationSeconds > 0
    ? Math.max(0, Math.min(1, remainingSeconds / durationSeconds))
    : 0;

  return (
    <div className="classroom-timer" role="timer" aria-live="off">
      <div className="classroom-timer-header">
        <span className="classroom-timer-title">Timer</span>
        <button className="classroom-timer-close" onClick={onClose} title="Close timer" aria-label="Close timer">
          <X size={14} />
        </button>
      </div>

      <div
        className={`classroom-timer-clock ${isFinished ? 'finished' : ''} ${isAlmostDone ? 'almost-done' : ''}`}
        aria-label={`${formatClock(remainingSeconds)} remaining`}
      >
        {formatClock(remainingSeconds)}
      </div>

      <div className="classroom-timer-progress" aria-hidden="true">
        <div className="classroom-timer-progress-fill" style={{ width: `${progress * 100}%` }} />
      </div>

      <div className="classroom-timer-presets">
        {PRESET_MINUTES.map((minutes) => (
          <button
            key={minutes}
            className={`classroom-timer-preset ${durationSeconds === minutes * SECONDS_PER_MINUTE ? 'active' : ''}`}
            onClick={() => selectPreset(minutes)}
          >
            {minutes}m
          </button>
        ))}
      </div>

      <div className="classroom-timer-controls">
        <button className="classroom-timer-button primary" onClick={toggleRunning} disabled={isFinished}>
          {isRunning ? <Pause size={14} /> : <Play size={14} />}
          {isRunning ? 'Pause' : 'Start'}
        </button>
        <button className="classroom-timer-button" onClick={reset}>
          <RotateCcw size={14} /> Reset
        </button>
      </div>
    </div>
  );
};

const SPOTLIGHT_RADIUS = 140;

/**
 * Dims the board everywhere except a circle that follows the pointer, so the
 * class looks where the teacher is looking. Purely visual: pointer-events are
 * disabled so drawing underneath still works.
 */
export const Spotlight = ({ onClose }) => {
  // Coordinates are relative to the overlay itself, which covers only the
  // board — the toolbar and header must stay bright and usable while the
  // spotlight is on.
  const overlayRef = useRef(null);
  const [position, setPosition] = useState({ x: -9999, y: -9999 });
  const frameRef = useRef(null);
  const pendingRef = useRef(null);

  useEffect(() => {
    const handleMove = (event) => {
      const rect = overlayRef.current?.getBoundingClientRect();
      if (!rect) return;
      pendingRef.current = {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top
      };
      if (frameRef.current !== null) return;
      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = null;
        if (pendingRef.current) setPosition(pendingRef.current);
      });
    };

    const handleKey = (event) => {
      if (event.key === 'Escape') onClose();
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('keydown', handleKey);
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    };
  }, [onClose]);

  return (
    <div
      ref={overlayRef}
      className="spotlight-overlay"
      aria-hidden="true"
      style={{
        background: `radial-gradient(circle ${SPOTLIGHT_RADIUS}px at ${position.x}px ${position.y}px, rgba(0,0,0,0) 0%, rgba(0,0,0,0) 70%, rgba(0,0,0,0.72) 100%)`
      }}
    />
  );
};
