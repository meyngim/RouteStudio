import { useCallback, useReducer } from 'react'
import type { Project } from '../../project'

/** Maximum undo depth. Snapshots share unchanged objects, so each step is cheap. */
export const historyLimit = 100
/** Consecutive edits to the same fields within this window merge into one undo step (slider drags, typing). */
const coalesceMs = 600

type State = {
  project: Project
  past: Project[]
  future: Project[]
  /** Fields touched by the latest commit and when, used to merge rapid edits. */
  last?: { keys: string, at: number }
}

type Action =
  | { type: 'commit', project: Project, at: number, merge: boolean }
  | { type: 'reset', project: Project }
  | { type: 'undo' }
  | { type: 'redo' }

function changedKeys(previous: Project, next: Project) {
  return (Object.keys(next) as (keyof Project)[]).filter(key => previous[key] !== next[key]).sort().join(',')
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'commit': {
      if (action.project === state.project) return state
      const keys = changedKeys(state.project, action.project)
      if (!keys) return { ...state, project: action.project }
      const merge = action.merge && state.last !== undefined && state.last.keys === keys
        && action.at - state.last.at < coalesceMs && state.past.length > 0
      return {
        project: action.project,
        past: merge ? state.past : [...state.past.slice(1 - historyLimit), state.project],
        future: [],
        last: { keys, at: action.at },
      }
    }
    case 'reset':
      return { project: action.project, past: [], future: [] }
    case 'undo': {
      const previous = state.past.at(-1)
      if (!previous) return state
      return { project: previous, past: state.past.slice(0, -1), future: [state.project, ...state.future] }
    }
    case 'redo': {
      const [next, ...future] = state.future
      if (!next) return state
      return { project: next, past: [...state.past, state.project], future }
    }
  }
}

/**
 * Single source of truth for the editable project with global undo and redo.
 * Every project change should go through `commit` so it can be undone.
 */
export function useProjectHistory(initial: () => Project) {
  const [state, dispatch] = useReducer(reducer, undefined, () => ({ project: initial(), past: [], future: [] }))
  /** Record a change. Pass `merge: false` for discrete actions that must stay separate undo steps. */
  const commit = useCallback((project: Project, { merge = true }: { merge?: boolean } = {}) =>
    dispatch({ type: 'commit', project, at: performance.now(), merge }), [])
  /** Replace the project and clear history, e.g. after opening a file. */
  const reset = useCallback((project: Project) => dispatch({ type: 'reset', project }), [])
  const undo = useCallback(() => dispatch({ type: 'undo' }), [])
  const redo = useCallback(() => dispatch({ type: 'redo' }), [])
  return {
    project: state.project,
    commit, reset, undo, redo,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    /** The project an undo would restore, for callers that need to preview it. */
    previous: state.past.at(-1),
    next: state.future[0],
  }
}
