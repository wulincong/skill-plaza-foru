import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Gallery } from './App';
import { installAnimationFrameFallback } from './animation-frame';
import { installConsoleCapture } from './console-capture';
import { EvalPage } from './EvalPage';
import { SelfTest } from './SelfTest';
import './styles.css';

installConsoleCapture();

const params = new URLSearchParams(window.location.search);
const selfTest = params.get('selftest');
const evalPage = params.has('eval');
const only = (params.get('only') ?? '').split(',').filter(Boolean);
// On the test pages charts must render even when the tab is not being painted.
if (selfTest || evalPage) installAnimationFrameFallback();

let page = <Gallery />;
if (evalPage) page = <EvalPage />;
else if (selfTest) page = <SelfTest isolated={selfTest === 'iso'} only={only} />;

createRoot(document.getElementById('root')!).render(<StrictMode>{page}</StrictMode>);
