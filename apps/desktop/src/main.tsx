import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { version } from '../src-tauri/tauri.conf.json';
import './styles.css';
import './workspace.css';
import './ui/controls.css';
import './ui/access.css';
import {language} from './ui/language';
document.documentElement.lang=language;
try{if(localStorage.getItem('metis.ui.contrast')==='high')document.documentElement.dataset.contrast='high'}catch{ /* Session defaults */ }

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
    <small className="release-mark">Pre {version}</small>
  </React.StrictMode>,
);
