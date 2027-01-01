import '@fontsource-variable/newsreader'
import '@fontsource-variable/manrope'
import { QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { cache } from './transport'
import './app.css'
import './layout.css'

const root = document.getElementById('root')
if (!root) throw Error('Missing app root')
createRoot(root).render(
  <QueryClientProvider client={cache}>
    <App />
  </QueryClientProvider>,
)
