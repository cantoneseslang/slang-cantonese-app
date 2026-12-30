'use client';

import { useRef, useState } from 'react';
import PhraseAudioButton from '../../components/PhraseAudioButton';

export default function DevAudioPlayerPreview() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playbackSpeed, setPlaybackSpeed] = useState('1');

  return (
    <div style={{ minHeight: '100vh', background: '#f3f4f6', padding: '1rem' }}>
      <div
        style={{
          marginBottom: '1rem',
          padding: '1rem',
          border: '1px solid #d1d5db',
          borderRadius: '8px',
          background: 'white',
        }}
      >
        <p style={{ fontSize: '0.875rem', fontWeight: 'bold', marginBottom: '0.25rem' }}>単語音声:</p>
        <p style={{ fontSize: '0.875rem', marginBottom: '0.5rem' }}>唔知嘅樣會唔會有效?</p>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'nowrap', width: '100%' }}>
          <PhraseAudioButton
            audioRef={audioRef}
            src="/button-click.mp3"
            playbackRate={parseFloat(playbackSpeed)}
            isMobile
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', whiteSpace: 'nowrap', flexShrink: 0 }}>
            <label style={{ fontSize: '0.875rem' }}>再生速度:</label>
            <select
              value={playbackSpeed}
              onChange={(event) => setPlaybackSpeed(event.target.value)}
              style={{
                boxSizing: 'border-box',
                minHeight: '56px',
                height: '56px',
                padding: '0 12px',
                fontSize: '1rem',
                fontWeight: 700,
                borderRadius: '16px',
                border: '1px solid rgba(0,0,0,0.1)',
                background: 'linear-gradient(145deg, #ffffff, #f5f5f7)',
              }}
            >
              <option value="0.5">0.5x</option>
              <option value="0.75">0.75x</option>
              <option value="1">1x</option>
              <option value="1.25">1.25x</option>
              <option value="1.5">1.5x</option>
              <option value="2">2x</option>
            </select>
          </div>
          <button
            type="button"
            style={{
              boxSizing: 'border-box',
              minHeight: '56px',
              height: '56px',
              padding: '0 12px',
              fontSize: '0.875rem',
              borderRadius: '16px',
              border: '1px solid rgba(0,0,0,0.1)',
              background: 'linear-gradient(145deg, #ffffff, #f5f5f7)',
              fontWeight: 600,
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            📋 コピー
          </button>
        </div>
      </div>
    </div>
  );
}
