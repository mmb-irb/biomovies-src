<template>
  <!-- The sequence strip (roadmap item 26), under the stage, shown by the tools strip's Sequence button: every chain of
       the structure (its name and number of residues, the letters, a number every 10; ligands and ions as named
       blocks after their chain, the waters as one block), two chains high at most, then it scrolls. Under each chain
       the room of one lane, filled with the residues of the representation selected in the clip's panel
       (DynamicRepresentation.vue; lighter where it draws part of a residue). In a transition or a fade, the lane of
       the representation selected in the nearest clip, faint. Hovering a letter lights its residue on the stage, and
       hovering an atom on the stage lights its letter; Go to scrolls to a residue. Only the chains in view are drawn.
       The strip edits the selected representation (not in a transition): a click adds a residue or removes it (a
       residue it draws, even in part), a drag a range (as its first residue), Shift+click from the last one; a ligand's
       block as a residue, the waters block as the chain's waters. Its selection becomes the custom list of the
       residues it draws (molstar/sequenceStrip.js selectionTextOf); one undo step each. -->
  <div id="sequence-strip">
    <div class="seq-bar">
      <span v-if="status.kind === 'repr'" class="seq-status seq-repr">
        <i :style="{ background: laneColor }"></i><b>{{ status.name }}</b> · {{ status.selection }}<span v-if="status.note" class="seq-note"> · {{ status.note }}</span>
      </span>
      <span v-else :class="['seq-status', status.kind === 'hint' ? 'seq-hint' : 'seq-muted']">{{ status.text }}</span>
      <span :class="['seq-line', lineKind ? `seq-line-${lineKind}` : '']" :title="line">{{ line }}</span>
      <input v-model="goto" class="seq-goto" :placeholder="gotoPlaceholder" aria-label="Go to a residue" @keydown.enter="goTo" @keydown.esc="goto = ''" />
    </div>
    <div ref="rowsEl" :class="['seq-rows', { 'seq-editable': editable }]" :style="{ maxHeight: rowsMaxHeight }" @mouseover="onOver" @mouseleave="onLeave" @mousedown="startEdit">
      <div v-if="!chains.length" class="seq-empty">No chains to show.</div>
      <div
        v-for="chain in chains"
        :key="chain.id"
        class="seq-chain"
        :data-chain="chain.id"
        :style="{ width: `${HEAD + chain.width}px` }"
      >
        <div class="seq-head">
          <b>{{ chain.id || '·' }}</b><span>{{ chain.count }}</span>
        </div>
        <div v-if="inView[chain.id]" class="seq-body" :style="{ width: `${chain.width}px` }">
          <div class="seq-ruler">
            <span v-for="tick in chain.ticks" :key="tick.x" class="seq-tick" :style="{ left: `${tick.x}px` }">{{ tick.label }}</span>
          </div>
          <div class="seq-letters">
            <span v-for="res in chain.residues" :key="res.key" class="seq-res" :data-k="res.key" :style="{ left: `${res.x}px` }">{{ res.letter }}</span>
            <span v-for="block in chain.blocks" :key="block.key" class="seq-block" :data-k="block.key" :style="{ left: `${block.x}px`, width: `${block.w}px` }">{{ block.label }}</span>
          </div>
          <div :class="['seq-lane', { 'seq-faint': readOnly }]">
            <span
              v-for="bar in lanes[chain.id] || []"
              :key="bar.x"
              :class="['seq-bar-run', { 'seq-part': bar.part }]"
              :style="{ left: `${bar.x}px`, width: `${bar.w}px`, backgroundColor: laneColor }"
            ></span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { ref, reactive, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import useStage from '@/modules/molstar/useStage'
import useSelections from '@/modules/molstar/useSelections'
import { getCurrentStructureRef, findOwnerStructureRef } from '@/modules/molstar/useComponents'
import { sequencesOf, drawnResidues, lociOfResidues, residueOfLoci, selectionTextOf } from '@/modules/molstar/sequenceStrip'
import structureStorage from '@/modules/structure/structureStorage'
import structureSettings from '@/modules/structure/structureSettings'
import useRepresentations from '@/modules/representations/useRepresentations'
import { stripRepresentationOf, stripColorOf } from '@/modules/representations/sequenceSelection'
import { selectionOfProperties } from '@/modules/structure/stageDiff'
import { cursorItem, timelineRevision } from '@/modules/timeline/cursorClip'
import structureHistory from '@/modules/structure/structureHistory'
import globals from '@/globals'

// sizes (px): the column of the chain names, a residue, the room between the letters and the blocks and between
// blocks, a block's letter, a chain (ruler + letters + lane + room under it)
const HEAD = 56
const CELL = 12
const GAP = 8
const BLOCK_CHAR = 6.6
const CHAIN_H = 40
// a notice or an error under the mouse stays this long before hovering replaces it (ms)
const LINE_KEEP = 4000
const CUSTOM = globals.selection.find(item => item.id === 'custom')
const EVERYTHING = globals.selection.find(item => item.id === '*')

export default {
  name: 'SequenceStrip',
  setup() {
    const { getStage } = useStage()
    const { resolveRepresentationSelection } = useSelections()
    const { getAllRepresentations, getStoredRepresentationsList, getClipRepresentations } = structureStorage()
    const { timeline, setSaved } = structureSettings()
    const { currentRepresentationName, changeSelectionRepresentation } = useRepresentations()
    const { pushToHistory } = structureHistory()

    const rowsEl = ref(null)
    const inView = reactive({})
    const goto = ref('')
    // the line in the strip's bar: what is under the mouse, or what an edit or Go to did ('notice', 'error')
    const line = ref('')
    const lineKind = ref('')
    let lineKeptUntil = 0
    const say = (text, kind = '', { fromHover = false } = {}) => {
      if(fromHover && Date.now() < lineKeptUntil) return
      line.value = text
      lineKind.value = kind
      lineKeptUntil = kind ? Date.now() + LINE_KEEP : 0
    }

    const plugin = () => getStage()
    const sharedStructure = () => plugin()?.state?.data?.cells?.get(getCurrentStructureRef())?.obj?.data || null

    // ---- the chains, laid out once per structure
    const sequences = ref(null)
    const chains = computed(() => {
      if(!sequences.value) return []
      return sequences.value.chains.map(chain => {
        const residues = chain.residues.map((res, i) => ({ ...res, x: i * CELL }))
        let x = residues.length * CELL
        const blocks = []
        const addBlock = (key, label) => {
          if(x > 0) x += GAP
          const w = Math.round(label.length * BLOCK_CHAR + 12)
          blocks.push({ key, label, x, w })
          x += w
        }
        chain.others.forEach(other => addBlock(other.key, other.label))
        if(chain.water) addBlock(chain.water.key, `HOH · ${chain.water.keys.length} water${chain.water.keys.length > 1 ? 's' : ''}`)
        // a number every 10 (and the first residue's), from the residue numbers
        const ticks = residues.filter((res, i) => i === 0 || res.num % 10 === 0)
          .filter((res, i, list) => i === 0 || res.x - list[i - 1].x >= 3 * CELL)
          .map(res => ({ x: res.x, label: res.seq }))
        return { id: chain.id, count: residues.length, residues, blocks, ticks, width: x + CELL }
      })
    })
    const rowsMaxHeight = computed(() => chains.value.length > 2 ? `${2 * CHAIN_H + 4}px` : 'none')
    const where = computed(() => {
      const map = new Map()
      chains.value.forEach((chain, row) => {
        chain.residues.forEach(res => map.set(res.key, { chain, row, x: res.x, name: `${res.comp} ${res.seq}`, w: CELL }))
        chain.blocks.forEach(block => map.set(block.key, { chain, row, x: block.x, name: block.label, w: block.w }))
      })
      return map
    })
    const loadSequences = () => {
      const structure = sharedStructure()
      if(!structure) return false
      sequences.value = sequencesOf(structure)
      // the chains in view at first are drawn with the strip, not a frame later (when the observer says so)
      sequences.value.chains.slice(0, 3).forEach(chain => { inView[chain.id] = true })
      return true
    }

    // ---- the clip whose representation the lane shows: the panel's clip; in a transition or a fade, the nearest clip
    const shown = computed(() => {
      timelineRevision.value
      const entries = getAllRepresentations()
      const curr = entries.find(entry => entry.id === currentRepresentationName.value)
      if(curr && curr.type !== 'trans') return { clip: curr.id, owners: [curr.id], readOnly: false }
      const item = cursorItem.value
      if(item?.kind !== 'transition') return null
      const before = entries.find(entry => entry.trans_out === item.id)?.id || null
      const after = entries.find(entry => entry.trans_in === item.id)?.id || null
      const kfs = getStoredRepresentationsList().find(entry => entry.id === item.id)?.keyframes
      const time = timeline.object?.getTime ? timeline.object.getTime() : null
      const nearAfter = kfs && time !== null ? time >= (kfs[0].val + kfs[kfs.length - 1].val) / 2 : false
      const order = (nearAfter ? [after, before] : [before, after]).filter(Boolean)
      const clip = order.find(id => stripRepresentationOf(id)) || order[0] || null
      return clip ? { clip, owners: [`${item.id}:init`, `${item.id}:end`], readOnly: true, transition: item.id } : null
    })
    const selectedRepr = computed(() => {
      const clip = shown.value?.clip
      const id = stripRepresentationOf(clip)
      if(!id) return null
      const list = getClipRepresentations(clip) || []
      const index = list.findIndex(item => item.id === id)
      return index < 0 ? null : { item: list[index], index }
    })
    const readOnly = computed(() => !!shown.value?.readOnly)
    // the representation's colour in the strip, the same as its card's frame (sequenceSelection.js)
    const laneColor = computed(() => selectedRepr.value ? stripColorOf(selectedRepr.value.index) : 'var(--notice-info)')
    const selectionLabel = (props) => {
      if(props.selection.id !== 'custom') return props.selection.name
      const text = (props.selectionText || '').trim() || 'All'
      return props.distBased ? `${props.distance} Å around ${text}` : text
    }
    const status = computed(() => {
      if(!shown.value) return { kind: 'muted', text: 'Place the timeline cursor on a clip, then select one of its representations in the panel to see its residues' }
      const repr = selectedRepr.value
      if(!repr) {
        return shown.value.readOnly
          ? { kind: 'muted', text: 'In a transition: select a representation in a clip next to it to see its residues' }
          : { kind: 'hint', text: 'Select a representation in the panel to see its residues' }
      }
      const props = repr.item.properties
      return {
        kind: 'repr',
        name: `${repr.index + 1} · ${props.style?.name || props.style?.id || ''}`,
        selection: selectionLabel(props),
        note: shown.value.readOnly ? 'the nearest clip, read only' : (repr.item.visible ? '' : 'hidden')
      }
    })
    const gotoPlaceholder = computed(() => {
      const chain = chains.value.find(c => c.residues.length)
      return chain ? `Go to ${chain.residues[Math.min(9, chain.residues.length - 1)].seq}:${chain.id}` : 'Go to'
    })

    // ---- the lane: runs of residues drawn alike (whole or in part), a block each; a drag shows what it will do
    const drawn = ref(new Map())
    const preview = ref(null)
    const shownDrawn = computed(() => {
      if(!preview.value) return drawn.value
      const map = new Map(drawn.value)
      preview.value.keys.forEach(key => preview.value.add ? map.set(key, 'whole') : map.delete(key))
      return map
    })
    const lanes = computed(() => {
      const out = {}
      chains.value.forEach(chain => {
        const bars = []
        let run = null
        chain.residues.forEach((res, i) => {
          const how = shownDrawn.value.get(res.key)
          if(!how) { run = null; return }
          if(run && run.how === how && run.end === i - 1) { run.end = i; run.w += CELL; return }
          bars.push(run = { x: res.x, w: CELL, part: how === 'part', how, end: i })
        })
        chain.blocks.forEach(block => {
          const how = shownDrawn.value.get(block.key)
          if(how) bars.push({ x: block.x, w: block.w, part: how === 'part' })
        })
        out[chain.id] = bars
      })
      return out
    })
    // the residues the selected representation's selection takes, in its clip's own structure (its frame)
    const selectionKey = computed(() => {
      const props = selectedRepr.value?.item.properties
      return props ? JSON.stringify(selectionOfProperties(props)) : null
    })
    const ownerStructure = (key) => {
      const p = plugin()
      if(!p) return null
      const ref = findOwnerStructureRef(p, getCurrentStructureRef(), key)
      return (ref && p.state.data.cells.get(ref)?.obj?.data) || null
    }
    const updateDrawn = () => {
      const props = selectedRepr.value?.item.properties
      const structure = props && (ownerStructure(shown.value.clip) || sharedStructure())
      if(!structure) { drawn.value = new Map(); return }
      try {
        drawn.value = drawnResidues(structure, resolveRepresentationSelection(selectionOfProperties(props)))
      } catch (e) {
        // a selection the panel has not accepted (it shows why): an empty lane
        drawn.value = new Map()
      }
    }
    watch([selectionKey, () => shown.value?.clip], updateDrawn)

    // ---- the chains in view are drawn
    let observer = null
    const observeRows = () => {
      if(!rowsEl.value) return
      observer?.disconnect()
      observer = new IntersectionObserver(entries => {
        entries.forEach(entry => { if(entry.isIntersecting) inView[entry.target.dataset.chain] = true })
      }, { root: rowsEl.value, rootMargin: '120px' })
      rowsEl.value.querySelectorAll('.seq-chain').forEach(el => observer.observe(el))
    }
    watch(chains, () => nextTick(observeRows))

    // ---- hover, both ways
    let hovered = null
    const mark = (key, on) => {
      if(!key || !rowsEl.value) return
      rowsEl.value.querySelectorAll(`[data-k="${CSS.escape(key)}"]`).forEach(el => el.classList.toggle('seq-hover', on))
    }
    const setHovered = (key) => {
      if(key === hovered) return
      mark(hovered, false)
      hovered = key
      mark(hovered, true)
    }
    const describe = (key) => {
      const at = where.value.get(key)
      if(!at) return ''
      const how = drawn.value.get(key)
      const repr = selectedRepr.value
      const inRepr = !repr ? '' : how === 'whole' ? ' · in it' : how === 'part' ? ' · in part in it' : ' · not in it'
      const water = sequences.value?.chains.some(chain => chain.water?.key === key)
      const click = !editable.value ? '' : ` · a click ${how ? 'removes' : 'adds'} ${water ? 'the chain\'s waters' : 'it'}`
      return `${at.name} · chain ${at.chain.id || '(no name)'}${inRepr}${click}`
    }
    const lightOnStage = (key) => {
      const p = plugin()
      const highlights = p?.managers?.interactivity?.lociHighlights
      if(!highlights) return
      if(!key) { highlights.clearHighlights(); return }
      const owners = shown.value ? shown.value.owners : []
      const structures = owners.map(ownerStructure).filter(Boolean)
      if(!structures.length) { highlights.clearHighlights(); return }
      structures.forEach((structure, i) => {
        const loci = lociOfResidues(structure, [key])
        if(i === 0) highlights.highlightOnly({ loci }, false)
        else highlights.highlight({ loci }, false)
      })
    }
    const onOver = (event) => {
      const key = event.target.closest?.('[data-k]')?.dataset.k || null
      if(key === hovered) return
      setHovered(key)
      if(drag && key) dragTo(key)
      say(key ? describe(key) : '', '', { fromHover: true })
      lightOnStage(key)
    }
    const onLeave = () => {
      setHovered(null)
      say('', '', { fromHover: true })
      lightOnStage(null)
    }
    // an atom under the mouse on the stage lights its letter (its chain's water block for a water)
    let hoverSubscription = null
    const fromStage = (event) => {
      const key = residueOfLoci(event?.current?.loci)
      setHovered(key ? (sequences.value?.waterOf.get(key) || key) : null)
    }

    // ---- Go to: a residue (40:A, 40, -5:J, 52A:H) or another molecule by its name (MK1, HOH)
    const goTo = async () => {
      const text = goto.value.trim()
      if(!text) return
      let key = null
      const m = text.match(/^(-?\d+[A-Za-z]?)(?::(\S*))?$/)
      if(m) {
        const chain = m[2] !== undefined ? chains.value.find(c => c.id === m[2]) : null
        const pool = chain ? [chain] : (m[2] === undefined ? chains.value : [])
        key = pool.map(c => c.residues.find(res => res.seq === m[1]) || c.blocks.find(b => b.label.split(' ')[1] === m[1])).find(Boolean)?.key || null
      } else {
        const name = text.toUpperCase()
        const water = name === 'HOH' || name === 'WATER'
        key = chains.value.map(c => c.blocks.find(b => water ? b.label.startsWith('HOH ·') : b.label.split(' ')[0] === name)).find(Boolean)?.key || null
      }
      if(!key) {
        const list = chains.value.map(c => c.residues.length ? `${c.id || '(no name)'} (${c.residues[0].seq} to ${c.residues[c.residues.length - 1].seq})` : (c.id || '(no name)')).join(', ')
        say(`No residue "${text}" in this structure. Its chains: ${list}.`, 'error')
        return
      }
      const at = where.value.get(key)
      inView[at.chain.id] = true
      await nextTick()
      const rows = rowsEl.value
      rows.scrollTop = at.row * CHAIN_H
      rows.scrollLeft = Math.max(0, HEAD + at.x - (rows.clientWidth - HEAD) / 2)
      await nextTick()
      rows.querySelectorAll(`[data-k="${CSS.escape(key)}"]`).forEach(el => {
        el.classList.add('seq-flash')
        setTimeout(() => el.classList.remove('seq-flash'), 1200)
      })
      say(describe(key))
    }

    // ---- editing the selected representation from the strip
    const editable = computed(() => !!selectedRepr.value && !readOnly.value)
    let drag = null
    let anchor = null
    // the residues from `a` to `b` in one chain's sequence; a block alone
    const between = (a, b) => {
      const from = where.value.get(a)
      const to = where.value.get(b)
      if(!from || !to || from.chain !== to.chain) return [b]
      const residues = from.chain.residues
      const i = residues.findIndex(res => res.key === a)
      const j = residues.findIndex(res => res.key === b)
      if(i < 0 || j < 0) return [b]
      return residues.slice(Math.min(i, j), Math.max(i, j) + 1).map(res => res.key)
    }
    const startEdit = (event) => {
      const key = event.target.closest?.('[data-k]')?.dataset.k
      if(!key || event.button !== 0 || !editable.value) return
      event.preventDefault()
      // a residue it draws (even in part) is removed, one it does not is added
      const add = !drawn.value.has(key)
      if(event.shiftKey && anchor) {
        const keys = between(anchor, key)
        anchor = key
        applyEdit(keys, add)
        return
      }
      anchor = key
      drag = { from: key, add }
      preview.value = { keys: new Set([key]), add }
      window.addEventListener('mouseup', endEdit)
    }
    const dragTo = (key) => {
      const keys = new Set(between(drag.from, key))
      preview.value = { keys, add: drag.add }
    }
    const endEdit = () => {
      window.removeEventListener('mouseup', endEdit)
      if(!drag) return
      const keys = [...(preview.value?.keys || [])]
      const add = drag.add
      drag = null
      applyEdit(keys, add).finally(() => { preview.value = null })
    }
    // `keys` (residues; a water block: its chain's waters) added to or removed from the representation: its selection
    // becomes the custom list of the residues it draws then (Everything when it is all of them)
    const applyEdit = async (keys, add) => {
      const repr = selectedRepr.value
      if(!repr || readOnly.value || !sequences.value) return
      const { info, chains: list } = sequences.value
      const targets = keys.flatMap(key => list.find(chain => chain.water?.key === key)?.water.keys || [key])
      const before = drawn.value
      const partial = [...before.values()].some(how => how === 'part')
      const next = new Set([...before.keys()].filter(key => info.has(key)))
      if(!partial && targets.every(key => add ? next.has(key) : !next.has(key))) return
      targets.forEach(key => add ? next.add(key) : next.delete(key))
      const name = status.value.name || 'The representation'
      if(!next.size) {
        say(`${name} would draw nothing: to remove it, use its bin in the panel.`, 'error')
        return
      }
      const props = repr.item.properties
      const was = selectionLabel(props)
      const wasList = props.selection.id === 'custom' && !props.distBased
      const text = selectionTextOf(ownerStructure(shown.value.clip) || sharedStructure(), next)
      const changes = text === null ? { selection: EVERYTHING, distBased: false } : { selection: CUSTOM, selectionText: text, distBased: false }
      const result = await changeSelectionRepresentation(shown.value.clip, repr.item.id, changes, { now: true })
      if(!result.ok) {
        say(result.error, 'error')
        return
      }
      setSaved(false)
      pushToHistory('representations', { item_type: 'selection', action: 'modify' })
      const what = targets.length === 1 ? describe(targets[0]).split(' · ').slice(0, 2).join(' · ') : `${targets.length} residues`
      if(!wasList && text !== null) say(`${add ? 'Added' : 'Removed'} ${what}. "${was}" is now a custom list of residues${partial ? ', whole residues (their side chains too)' : ''}; Undo brings it back.`, 'notice')
      else say(`${add ? 'Added' : 'Removed'} ${what}.`)
    }

    let retry = null
    onMounted(() => {
      // the structure is there once the stage has loaded it
      if(!loadSequences()) retry = setInterval(() => { if(loadSequences()) { clearInterval(retry); retry = null } }, 300)
      hoverSubscription = plugin()?.behaviors?.interaction?.hover?.subscribe(fromStage)
      // the stage is shorter now: Mol*'s canvas follows at once (its own ResizeObserver is throttled, and the old canvas
      // covered the strip meanwhile); the Sequence button does the same when the strip goes
      plugin()?.handleResize?.()
      nextTick(observeRows)
      updateDrawn()
    })
    onBeforeUnmount(() => {
      if(retry) clearInterval(retry)
      observer?.disconnect()
      hoverSubscription?.unsubscribe()
      window.removeEventListener('mouseup', endEdit)
      plugin()?.managers?.interactivity?.lociHighlights?.clearHighlights()
    })

    return {
      HEAD, rowsEl, inView, chains, rowsMaxHeight, lanes, laneColor, readOnly, status, line, lineKind, goto, gotoPlaceholder,
      editable, onOver, onLeave, goTo, startEdit
    }
  }
}
</script>

<style>
  #sequence-strip { flex: none; background: var(--black-background); color: var(--light-text); border-top: 1px solid var(--common-grey); font-size: 11px; user-select: none; }
  .seq-bar { display: flex; align-items: center; gap: .75rem; padding: 3px 8px; border-bottom: 1px solid var(--common-grey); min-height: 24px; }
  .seq-status { flex: none; white-space: nowrap; }
  .seq-hint { color: var(--notice-warn); }
  .seq-hint::after { content: "\00a0\2192"; }
  .seq-muted { color: var(--button-light-grey); }
  .seq-repr i { display: inline-block; width: 9px; height: 9px; border-radius: 2px; margin-right: 5px; vertical-align: -1px; }
  .seq-repr .seq-note { color: var(--button-light-grey); }
  .seq-line { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--button-light-grey); }
  .seq-line-error { color: var(--notice-error); }
  .seq-line-notice { color: var(--notice-warn); }
  .seq-editable .seq-res, .seq-editable .seq-block { cursor: pointer; }
  .seq-goto { flex: none; width: 110px; font: inherit; font-family: monospace; background: var(--input-background); color: var(--input-color); border: 1px solid var(--common-grey); border-radius: 3px; padding: 1px 5px; }
  .seq-goto:focus { outline: 1px solid var(--notice-info); }
  .seq-rows { overflow: auto; padding: 2px 0; }
  .seq-empty { padding: 6px 10px; color: var(--button-light-grey); }
  .seq-chain { position: relative; height: 40px; display: flex; }
  .seq-head { position: sticky; left: 0; z-index: 2; flex: 0 0 56px; height: 34px; box-sizing: border-box; padding: 13px 8px 0; background: var(--black-background); display: flex; gap: 5px; align-items: center; white-space: nowrap; }
  .seq-head b { font-family: monospace; font-size: 12px; }
  .seq-head span { font-family: monospace; font-size: 10px; color: var(--button-light-grey); }
  .seq-body { position: relative; height: 34px; margin-right: 12px; font-family: monospace; }
  .seq-ruler { position: relative; height: 12px; }
  .seq-tick { position: absolute; top: 0; font-size: 9px; line-height: 12px; color: var(--button-light-grey); white-space: nowrap; border-left: 1px solid var(--common-grey); padding-left: 2px; }
  .seq-letters { position: relative; height: 16px; }
  .seq-res { position: absolute; top: 0; width: 12px; height: 16px; line-height: 16px; text-align: center; border-radius: 2px; cursor: default; }
  .seq-block { position: absolute; top: 0; height: 16px; line-height: 14px; box-sizing: border-box; padding: 0 5px; border: 1px dashed var(--common-grey); border-radius: 3px; font-size: 10px; white-space: nowrap; overflow: hidden; cursor: default; }
  .seq-res.seq-hover, .seq-block.seq-hover { background: var(--light-text); color: var(--black-background); }
  .seq-res.seq-flash, .seq-block.seq-flash { background: var(--notice-info); color: var(--black-background); }
  .seq-lane { position: relative; height: 6px; }
  .seq-lane.seq-faint { opacity: .4; }
  .seq-bar-run { position: absolute; top: 1px; height: 4px; border-radius: 2px; }
  .seq-bar-run.seq-part { opacity: .6; background-image: repeating-linear-gradient(90deg, transparent 0 3px, var(--black-background) 3px 5px); }
</style>
