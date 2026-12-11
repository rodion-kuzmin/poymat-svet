import React from 'react';
import { createRoot } from 'react-dom/client';
import { Theme } from '@radix-ui/themes';
import '@radix-ui/themes/styles.css';
import '@fontsource-variable/manrope';
import './style.css';
import { App } from './App.jsx';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Theme appearance="light" accentColor="green" grayColor="sage" radius="large">
      <App />
    </Theme>
  </React.StrictMode>,
);
