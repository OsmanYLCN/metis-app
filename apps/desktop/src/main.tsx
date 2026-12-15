import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { version } from '../src-tauri/tauri.conf.json';
import './styles.css';
import './workspace.css';
import './ui/controls.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
    <small className="release-mark">Pre {version}</small>
  </React.StrictMode>,
);
