// src/ShareDialog.js
//
// Start or join a shared board. Replaces the previous flow, which generated a
// random hash and dumped a URL into window.alert() — unusable for reading out
// to a class.

import React, { useState, useCallback, useEffect, useRef } from 'react';
import { Users, Copy, Check, X, LogOut, Link2 } from 'lucide-react';
import { generateRoomCode, normalizeRoomCode, isValidRoomCode } from './roomCode';
import './ShareDialog.css';

const COPIED_FEEDBACK_MS = 1800;

const buildShareUrl = (code) =>
  `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(code)}`;

/** Clipboard API needs a secure context; fall back to a hidden textarea. */
const copyText = async (text) => {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the legacy path.
  }

  try {
    const scratch = document.createElement('textarea');
    scratch.value = text;
    scratch.setAttribute('readonly', '');
    scratch.style.position = 'fixed';
    scratch.style.opacity = '0';
    document.body.appendChild(scratch);
    scratch.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(scratch);
    return ok;
  } catch {
    return false;
  }
};

const ShareDialog = ({ isOpen, onClose, roomCode, isConnected, peerCount, onJoin, onLeave }) => {
  const [joinInput, setJoinInput] = useState('');
  const [joinError, setJoinError] = useState('');
  const [copied, setCopied] = useState(null);
  const dialogRef = useRef(null);
  const copyTimerRef = useRef(null);

  useEffect(() => () => clearTimeout(copyTimerRef.current), []);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const flagCopied = useCallback((what) => {
    setCopied(what);
    clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopied(null), COPIED_FEEDBACK_MS);
  }, []);

  const handleStart = useCallback(() => {
    onJoin(generateRoomCode());
  }, [onJoin]);

  const handleJoin = useCallback((event) => {
    event.preventDefault();
    const code = normalizeRoomCode(joinInput);
    if (!isValidRoomCode(code)) {
      setJoinError('That code does not look right. Codes look like "swift-otter-42".');
      return;
    }
    setJoinError('');
    setJoinInput('');
    onJoin(code);
  }, [joinInput, onJoin]);

  const handleCopyCode = useCallback(async () => {
    if (await copyText(roomCode)) flagCopied('code');
  }, [roomCode, flagCopied]);

  const handleCopyLink = useCallback(async () => {
    if (await copyText(buildShareUrl(roomCode))) flagCopied('link');
  }, [roomCode, flagCopied]);

  if (!isOpen) return null;

  return (
    <div
      className="share-dialog-backdrop"
      onMouseDown={(event) => {
        if (!dialogRef.current?.contains(event.target)) onClose();
      }}
    >
      <div className="share-dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-label="Share this board">
        <div className="share-dialog-header">
          <h2 className="share-dialog-title">
            <Users size={16} /> Share this board
          </h2>
          <button className="share-dialog-close" onClick={onClose} title="Close" aria-label="Close">
            <X size={16} />
          </button>
        </div>

        {roomCode ? (
          <div className="share-dialog-body">
            <p className="share-dialog-hint">
              Read this code out to your class, or send them the link.
            </p>

            <div className="share-room-code" aria-label={`Room code ${roomCode}`}>
              {roomCode}
            </div>

            <div className="share-dialog-actions">
              <button className="share-button" onClick={handleCopyCode}>
                {copied === 'code' ? <Check size={14} /> : <Copy size={14} />}
                {copied === 'code' ? 'Copied' : 'Copy code'}
              </button>
              <button className="share-button" onClick={handleCopyLink}>
                {copied === 'link' ? <Check size={14} /> : <Link2 size={14} />}
                {copied === 'link' ? 'Copied' : 'Copy link'}
              </button>
            </div>

            <div className="share-status">
              <span className={`share-status-dot ${isConnected ? 'connected' : 'disconnected'}`} />
              {isConnected
                ? `Connected — ${peerCount} other ${peerCount === 1 ? 'person' : 'people'} on this board`
                : 'Connecting to the collaboration server…'}
            </div>

            {!isConnected && (
              <p className="share-dialog-note">
                If this does not connect, the collaboration server may not be
                running. Everything you draw is still saved on this device.
              </p>
            )}

            <button className="share-button leave" onClick={onLeave}>
              <LogOut size={14} /> Leave session
            </button>
          </div>
        ) : (
          <div className="share-dialog-body">
            <p className="share-dialog-hint">
              Start a session to draw together in real time, or join one with a
              code someone gave you.
            </p>

            <button className="share-button primary" onClick={handleStart}>
              <Users size={14} /> Start a session
            </button>

            <div className="share-divider"><span>or</span></div>

            <form onSubmit={handleJoin} className="share-join-form">
              <label className="share-join-label" htmlFor="share-join-input">
                Join with a code
              </label>
              <div className="share-join-row">
                <input
                  id="share-join-input"
                  className="share-join-input"
                  value={joinInput}
                  onChange={(event) => { setJoinInput(event.target.value); setJoinError(''); }}
                  placeholder="swift-otter-42"
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck="false"
                />
                <button type="submit" className="share-button" disabled={!joinInput.trim()}>
                  Join
                </button>
              </div>
              {joinError && <p className="share-join-error">{joinError}</p>}
            </form>
          </div>
        )}
      </div>
    </div>
  );
};

export default ShareDialog;
