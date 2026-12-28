import React, { useState, useEffect } from 'react';
import Dither from '../components/Dither';
import './AdvertTimer.css';

const DEFAULT_SECONDS = 12 * 60;
const WARNING_SECONDS = 8 * 60;

function playBeep(context, duration) {
  if (!context) return;
  const at = context.currentTime;
  const tone = context.createOscillator();
  const volume = context.createGain();
  tone.frequency.value = 880;
  volume.gain.setValueAtTime(0, at);
  volume.gain.linearRampToValueAtTime(0.85, at + 0.01);
  volume.gain.setValueAtTime(0.85, at + duration - 0.05);
  volume.gain.linearRampToValueAtTime(0, at + duration);
  tone.connect(volume).connect(context.destination);
  tone.start(at);
  tone.stop(at + duration);
}

export default function AdvertTimerV2() {
  const [totalTime, setTotalTime] = useState(DEFAULT_SECONDS);
  const [isRunning, setIsRunning] = useState(false);
  const [customMinutes, setCustomMinutes] = useState("");
  const [customSeconds, setCustomSeconds] = useState("");
  const [showCustomInput, setShowCustomInput] = useState(false);

  const deadlineRef = React.useRef(0);
  const totalTimeMsRef = React.useRef(DEFAULT_SECONDS * 1000);
  const timeLeftMsRef = React.useRef(DEFAULT_SECONDS * 1000);
  const audioRef = React.useRef(null);

  useEffect(() => () => { audioRef.current?.close(); }, []);

  // We keep a separate state for the UI updates so the arc can be ultra smooth
  const [smoothProgress, setSmoothProgress] = useState(1);
  const [displaySeconds, setDisplaySeconds] = useState(DEFAULT_SECONDS);

  // Use the same deadline for the digits and sound. The audio clock can drift
  // over several minutes, so only start the tone when we cross the threshold.
  const updateTimer = React.useCallback(() => {
    const previous = timeLeftMsRef.current;
    const remaining = Math.max(0, deadlineRef.current - performance.now());
    const warningAt = totalTimeMsRef.current - WARNING_SECONDS * 1000;
    timeLeftMsRef.current = remaining;
    setSmoothProgress(remaining / totalTimeMsRef.current);
    setDisplaySeconds(Math.ceil(remaining / 1000));

    if (previous > 0 && remaining === 0) {
      setIsRunning(false);
      playBeep(audioRef.current, 1.5);
    } else if (previous > warningAt && remaining <= warningAt) {
      playBeep(audioRef.current, 0.9);
    }
    return remaining;
  }, []);

  useEffect(() => {
    if (!isRunning) return;
    let frame;
    let timeout;
    const animate = () => {
      if (updateTimer() > 0) frame = requestAnimationFrame(animate);
    };
    // Wake at each alert even if the browser has paused animation frames.
    const wakeAtAlert = () => {
      const remaining = updateTimer();
      if (!remaining) return;
      const warningAt = totalTimeMsRef.current - WARNING_SECONDS * 1000;
      const next = remaining > warningAt && warningAt > 0 ? warningAt : 0;
      timeout = setTimeout(wakeAtAlert, Math.ceil(remaining - next));
    };
    wakeAtAlert();
    frame = requestAnimationFrame(animate);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timeout);
    };
  }, [isRunning, updateTimer]);

  const toggleTimer = () => {
    if (isRunning) {
      updateTimer();
    } else {
      if (timeLeftMsRef.current === 0) resetTimer(totalTime);
      if (!audioRef.current && window.AudioContext) {
        audioRef.current = new AudioContext({ latencyHint: 'interactive' });
      }
      audioRef.current?.resume();
      deadlineRef.current = performance.now() + timeLeftMsRef.current;
    }
    setIsRunning(!isRunning);
  };

  const resetTimer = (totalSeconds) => {
    audioRef.current?.close();
    audioRef.current = null;
    const ms = totalSeconds * 1000;
    totalTimeMsRef.current = ms;
    timeLeftMsRef.current = ms;
    setSmoothProgress(1);
    setDisplaySeconds(totalSeconds);
    setTotalTime(totalSeconds);
    setIsRunning(false);
  };

  const handleCustomSet = (e) => {
    e.preventDefault();
    const mins = parseInt(customMinutes) || 0;
    const secs = parseInt(customSeconds) || 0;
    const totalSecs = mins * 60 + secs;
    if (totalSecs > 0) {
      resetTimer(totalSecs);
      setCustomMinutes("");
      setCustomSeconds("");
      setShowCustomInput(false);
    }
  };

  const formatTime = (seconds) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const progress = smoothProgress;
  const elapsedSeconds = totalTime - displaySeconds;
  const timerColor = elapsedSeconds >= WARNING_SECONDS
    ? "#ed2024"
    : elapsedSeconds >= WARNING_SECONDS / 2 ? "#eab308" : "#22c55e";

  // SVG calculations
  const cx = 500;
  const cy = 612.5;
  const radius = 512.5;
  const strokeWidth = 90;
  const ARC_LENGTH = 1383.2;
  const TOTAL_CIRCUMFERENCE = 3220.1;

  // Calculate moving indicator coordinates along the arc
  const currentAngleDeg = 192.6804 + (progress * 154.6392);
  const currentAngleRad = currentAngleDeg * (Math.PI / 180);
  
  const innerNeedleR = radius - strokeWidth / 2 - 10;
  const outerNeedleR = radius + strokeWidth / 2 + 10;

  const needleX1 = cx + innerNeedleR * Math.cos(currentAngleRad);
  const needleY1 = cy + innerNeedleR * Math.sin(currentAngleRad);
  const needleX2 = cx + outerNeedleR * Math.cos(currentAngleRad);
  const needleY2 = cy + outerNeedleR * Math.sin(currentAngleRad);

  // Generate ticks
  const ticks = [];
  const numTicks = 120;
  for (let i = 0; i < numTicks; i++) {
    const angleDeg = 192.6804 + (i / (numTicks - 1)) * 154.6392;
    const rad = angleDeg * (Math.PI / 180);
    const tickStartR = radius + strokeWidth / 2 + 8;
    const tickEndR = radius + strokeWidth / 2 + 16;

    const x1 = cx + tickStartR * Math.cos(rad);
    const y1 = cy + tickStartR * Math.sin(rad);
    const x2 = cx + tickEndR * Math.cos(rad);
    const y2 = cy + tickEndR * Math.sin(rad);

    const progressAngle = 192.6804 + progress * 154.6392;
    const isActive = angleDeg <= progressAngle;

    ticks.push({ x1, y1, x2, y2, isActive });
  }

  return (
    <div className="advert-timer-page advert-timer-v2">
      {/* Retro Dither Background */}
      <div className="dither-bg">
        <Dither
          waveColor={[0.4, 0.02, 0.02]}
          disableAnimation={false}
          enableMouseInteraction={true}
          mouseRadius={0.3}
          colorNum={4}
          waveAmplitude={0.3}
          waveFrequency={3}
          waveSpeed={0.05}
        />
      </div>
      <div className="grid-overlay"></div>

      {/* Top Nav-Style Pill Container */}
      <div className="nav-pill">
        <div className="nav-brand">
          <span className="brand-dot"></span>
          CODERED'26
        </div>
        
        <div className="nav-items">
          <button 
            className={`nav-item ${totalTime === 2 * 60 ? 'active' : ''}`}
            onClick={() => resetTimer(2 * 60)}
          >
            2 Min
          </button>
          <button 
            className={`nav-item ${totalTime === 3 * 60 ? 'active' : ''}`}
            onClick={() => resetTimer(3 * 60)}
          >
            3 Min
          </button>
          <button 
            className={`nav-item ${totalTime === 5 * 60 ? 'active' : ''}`}
            onClick={() => resetTimer(5 * 60)}
          >
            5 Min
          </button>
          <button
            className={`nav-item ${totalTime === DEFAULT_SECONDS ? 'active' : ''}`}
            onClick={() => resetTimer(DEFAULT_SECONDS)}
          >
            12 Min
          </button>
          
          {showCustomInput ? (
            <form onSubmit={handleCustomSet} className="nav-custom-form" style={{ display: 'flex', gap: '0.25rem', alignItems: 'center' }}>
              <input 
                type="number"
                value={customMinutes}
                onChange={(e) => setCustomMinutes(e.target.value)}
                className="nav-custom-input"
                autoFocus
                placeholder="MIN"
                min="0"
                style={{ width: '60px', textAlign: 'center' }}
              />
              <span style={{ color: 'rgba(255, 255, 255, 0.5)' }}>:</span>
              <input 
                type="number"
                value={customSeconds}
                onChange={(e) => setCustomSeconds(e.target.value)}
                className="nav-custom-input"
                placeholder="SEC"
                min="0"
                max="59"
                style={{ width: '60px', textAlign: 'center' }}
              />
              <button type="submit" style={{ display: 'none' }}>Set</button>
            </form>
          ) : (
            <button 
              className="nav-item"
              onClick={() => setShowCustomInput(true)}
            >
              Custom
            </button>
          )}
        </div>

        <button className="nav-action" onClick={toggleTimer}>
          {isRunning ? 'Pause' : 'Start Timer'}
        </button>
        <button className="nav-action" onClick={() => resetTimer(totalTime)}>
          Reset
        </button>
      </div>

      <div className="content-container">
        
      </div>

      <div className="timer-container" style={{ "--theme-color": timerColor }}>
        <svg viewBox="0 0 1000 500" className="timer-svg">
          <defs>
            <filter id="arc-glow-v2" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="6" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
            <filter id="needle-glow-v2" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
          
          {/* Background track (empty part of arc) */}
          <path 
            d="M 0 500 A 512.5 512.5 0 0 1 1000 500"
            fill="none" 
            stroke="#301315"
            strokeWidth={strokeWidth}
          />

          {/* Filled glowing progress arc */}
          <path 
            d="M 0 500 A 512.5 512.5 0 0 1 1000 500"
            fill="none" 
            stroke="var(--theme-color)" 
            strokeWidth={strokeWidth}
            strokeDasharray={`${ARC_LENGTH * progress} ${TOTAL_CIRCUMFERENCE}`}
            filter="url(#arc-glow-v2)"
          />

          {/* Dynamic moving needle marker */}
          <line 
            x1={needleX1} 
            y1={needleY1} 
            x2={needleX2} 
            y2={needleY2} 
            stroke="var(--theme-color)" 
            strokeWidth="3.5"
            filter="url(#needle-glow-v2)"
          />

          {/* Ticks along the outer edge */}
          {ticks.map((tick, i) => (
            <line 
              key={i}
              x1={tick.x1} 
              y1={tick.y1} 
              x2={tick.x2} 
              y2={tick.y2}
              stroke={tick.isActive ? "var(--theme-color)" : "#6b0e12"}
              strokeWidth="1.5"
              style={{ transition: 'stroke 0.5s ease' }}
            />
          ))}
        </svg>

        {/* Floating time display centered in the arc */}
        <div className="time-display">
          <div className="time-value">
            {formatTime(displaySeconds)}
          </div>
          <h2 className="timer-main-label">CODERED'26</h2>
        </div>
      </div>
    </div>
  );
}
