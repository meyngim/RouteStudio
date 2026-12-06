import { createRoot } from 'react-dom/client'
import 'cesium/Build/Cesium/Widgets/widgets.css'
import './style.css'
import { Studio } from './editor/Studio'

createRoot(document.getElementById('root')!).render(<Studio />)
