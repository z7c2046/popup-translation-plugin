import './themeInit';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

// Official Animal Island UI CSS
import 'animal-island-ui/dist/index.css';

// Project theme variables & responsive styles
import './styles/variables.css';
import './styles/components.css';
import '../../Popup Translator Extension/assets/mono-palette.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
