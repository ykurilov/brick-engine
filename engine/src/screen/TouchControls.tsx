import { useEffect, useRef, type PointerEvent } from 'react';
import { useButtonStore, useJoystickStore } from 'ecctrl/input';
import './touchControls.css';

const STICK_RADIUS = 52;

/** The stick comes to wherever the left thumb lands and returns home when it is lifted. */
function ThumbStick() {
  const zoneRef = useRef<HTMLDivElement>(null);
  const baseRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const touchRef = useRef<{ id: number; x: number; y: number } | null>(null);

  const release = () => {
    touchRef.current = null;
    useJoystickStore.getState().resetJoystick();
    baseRef.current?.classList.remove('stick-held');
    if (baseRef.current) baseRef.current.style.transform = '';
    if (knobRef.current) knobRef.current.style.transform = '';
  };

  useEffect(() => {
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('blur', release);
      useJoystickStore.getState().resetJoystick();
    };
  }, []);

  const onPointerDown = (e: PointerEvent) => {
    const zone = zoneRef.current?.getBoundingClientRect();
    const base = baseRef.current;
    if (touchRef.current || !zone || !base) return;
    e.preventDefault();
    zoneRef.current?.setPointerCapture(e.pointerId);
    // Keep the whole stick on screen even when the thumb lands on the very edge
    const margin = STICK_RADIUS + 14;
    const x = Math.min(Math.max(e.clientX, zone.left + margin), zone.right - margin / 2);
    const y = Math.min(Math.max(e.clientY, zone.top + margin / 2), zone.bottom - margin);
    touchRef.current = { id: e.pointerId, x, y };
    const homeX = zone.left + base.offsetLeft + base.offsetWidth / 2;
    const homeY = zone.top + base.offsetTop + base.offsetHeight / 2;
    base.classList.add('stick-held');
    base.style.transform = `translate(${x - homeX}px, ${y - homeY}px)`;
    push(e.clientX, e.clientY);
  };

  const push = (clientX: number, clientY: number) => {
    const touch = touchRef.current;
    if (!touch || !knobRef.current) return;
    let dx = clientX - touch.x;
    let dy = clientY - touch.y;
    const distance = Math.hypot(dx, dy);
    if (distance > STICK_RADIUS) {
      dx *= STICK_RADIUS / distance;
      dy *= STICK_RADIUS / distance;
    }
    knobRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
    useJoystickStore.getState().setJoystick(dx / STICK_RADIUS, -dy / STICK_RADIUS);
  };

  const onRelease = (e: PointerEvent) => {
    if (touchRef.current?.id === e.pointerId) release();
  };

  return (
    <div
      ref={zoneRef}
      className="stick-zone"
      onPointerDown={onPointerDown}
      onPointerMove={(e) => {
        if (touchRef.current?.id === e.pointerId) push(e.clientX, e.clientY);
      }}
      onPointerUp={onRelease}
      onPointerCancel={onRelease}
      onLostPointerCapture={onRelease}
    >
      <div ref={baseRef} className="stick-base">
        <div ref={knobRef} className="stick-knob" />
      </div>
    </div>
  );
}

function JumpButton() {
  const pointerRef = useRef<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const setPressed = (pressed: boolean) => {
    useButtonStore.getState().setButtonActive('jump', pressed);
    ref.current?.classList.toggle('jump-pressed', pressed);
  };
  const release = () => {
    pointerRef.current = null;
    setPressed(false);
  };

  useEffect(() => {
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('blur', release);
      useButtonStore.getState().setButtonActive('jump', false);
    };
  }, []);

  const onRelease = (e: PointerEvent) => {
    if (pointerRef.current === e.pointerId) release();
  };

  return (
    <div
      ref={ref}
      className="jump-button"
      role="button"
      aria-label="Прыжок"
      onPointerDown={(e) => {
        if (pointerRef.current !== null) return;
        e.preventDefault();
        pointerRef.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        setPressed(true);
      }}
      onPointerUp={onRelease}
      onPointerCancel={onRelease}
      onLostPointerCapture={onRelease}
    >
      <div className="jump-cap">
        <svg viewBox="0 0 32 32" fill="#fff" stroke="var(--ink)" strokeWidth="2.6" strokeLinejoin="round" aria-hidden="true">
          <path d="M16 4 27 16h-6v11H11V16H5z" />
        </svg>
      </div>
    </div>
  );
}

export function TouchControls() {
  return (
    <div className="touch-controls">
      <ThumbStick />
      <JumpButton />
    </div>
  );
}
