import './styles/compiled.css';
import { GameManager } from './game/GameManager';
import { Logger } from './utils/Logger';

function bootstrapDeepworks(): void {
  const hostRoot = document.getElementById('deepworks-root');
  const canvasHost = document.getElementById('deepworks-canvas-host');
  const uiRoot = document.getElementById('deepworks-ui-root');

  if (!hostRoot || !canvasHost || !uiRoot) {
    Logger.error('main', 'Missing required DOM mount elements for Deepworks.');
    return;
  }

  const manager = new GameManager(hostRoot, canvasHost, uiRoot);

  window.addEventListener('error', (event) => {
    Logger.error('window', event.message || 'Unhandled runtime error', event.error);
  });

  window.addEventListener('unhandledrejection', (event) => {
    Logger.error('promise', 'Unhandled promise rejection', event.reason);
  });

  manager.start();

  // Expose read-only inspection handle for Phase 1 diagnostics without polluting gameplay state.
  (window as unknown as { __DEEPWORKS_APP__?: GameManager }).__DEEPWORKS_APP__ = manager;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrapDeepworks, { once: true });
} else {
  bootstrapDeepworks();
}
