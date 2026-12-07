import { createRoot } from 'react-dom/client'
import 'cesium/Build/Cesium/Widgets/widgets.css'
import './styles/tokens.css'
import './style.css'
import './styles/layout.css'
import { Studio } from './editor/Studio'

createRoot(document.getElementById('root')!).render(<Studio />)
