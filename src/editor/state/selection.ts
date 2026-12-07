/**
 * One selection for the whole editor. The layers list, the canvas, and the timeline all
 * read and write this, and the inspector shows the selected object.
 */
export type SelectionKind = 'stop' | 'leg' | 'route' | 'country' | 'area' | 'pin' | 'annotation' | 'image' | 'motion' | 'shot' | 'cue' | 'voiceover' | 'arrow' | 'strike' | 'overlay' | 'zone' | 'range' | 'unit'

export type Selection = { kind: SelectionKind, id: string } | undefined

export function selectedId(selection: Selection, kind: SelectionKind) {
  return selection?.kind === kind ? selection.id : undefined
}
