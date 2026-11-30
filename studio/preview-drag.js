// Runs inside the preview frame. Only the completed edit crosses the message port.
window.setupPortfolioPreviewDrag = (port) => {
  const selector = 'figure[data-studio-top]'
  const {unit} = window.PORTFOLIO_LAYOUT
  let drag
  let enabled = false

  const handle = (name, label) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = `studio-preview-${name}`
    button.setAttribute('aria-label', label)
    button.title = label
    return button
  }

  function cancel() {
    if (!drag) return
    const {figure, target, pointer} = drag
    drag = undefined
    if (figure.hasPointerCapture(pointer)) figure.releasePointerCapture(pointer)
    figure.classList.remove('studio-preview-dragging')
    target?.classList.remove('studio-preview-drop')
    figure.style.removeProperty('transform')
    figure.style.removeProperty('width')
    figure.style.removeProperty('height')
  }

  function refresh(allowEditing, focusKey) {
    cancel()
    enabled = allowEditing
    if (!enabled) return
    for (const figure of document.querySelectorAll(selector)) {
      figure.classList.add('studio-preview-editable')
      figure.classList.toggle('studio-preview-selected', focusKey &&
        figure.dataset.studioPath.includes(`[_key==${JSON.stringify(focusKey)}]`))
      const move = handle('move', 'Beeld verslepen')
      move.textContent = '✥'
      figure.append(move, handle('resize', 'Beeld groter of kleiner maken'))
    }
  }

  function dropLanes(source, row) {
    return Array.from(document.querySelectorAll(selector)).flatMap((figure) => {
      if (figure === source || figure.dataset.studioPath.split('.items[')[0] === row) return []
      const bounds = figure.getBoundingClientRect()
      const {left, right} = figure.parentElement.getBoundingClientRect()
      return [{figure, left, right, top: bounds.top + window.scrollY, bottom: bounds.bottom + window.scrollY}]
    })
  }

  function findDropTarget(event) {
    const y = event.clientY + window.scrollY
    return drag.lanes.find(({left, right, top, bottom}) =>
      event.clientX >= left && event.clientX <= right && y >= top && y <= bottom)?.figure
  }

  document.addEventListener('pointerdown', (event) => {
    if (!enabled || !event.isPrimary || event.button !== 0 || drag) return
    const figure = event.target.closest(selector)
    if (!figure) return
    const resize = event.target.closest('.studio-preview-resize')
    const move = event.target.closest('.studio-preview-move')
    if (!resize && !move && (event.pointerType === 'touch' || event.target.closest('button'))) return

    const grid = figure.parentElement
    const rect = figure.getBoundingClientRect()
    const step = grid.getBoundingClientRect().width / 24
    if (!step) return
    const path = figure.dataset.studioPath
    const start = {
      column: Number(figure.style.gridColumnStart), top: Number(figure.dataset.studioTop),
      width: Number(figure.style.gridColumnEnd.slice(5)), height: Number(figure.style.gridRowEnd.slice(5)),
    }
    drag = {
      figure, path, rect, step, start, resize: Boolean(resize),
      lanes: resize ? [] : dropLanes(figure, path.split('.items[')[0]),
      pointer: event.pointerId, x: event.clientX, y: event.clientY, scroll: window.scrollY,
    }
    figure.setPointerCapture(event.pointerId)
    event.preventDefault()
  })

  document.addEventListener('pointermove', (event) => {
    if (!drag || drag.pointer !== event.pointerId) return
    const {figure, rect, step, start, resize} = drag
    const x = event.clientX - drag.x
    const y = event.clientY - drag.y + window.scrollY - drag.scroll
    if (!drag.moved && Math.hypot(x, y) < 4) return
    drag.moved = true
    figure.classList.add('studio-preview-dragging')
    const dx = Math.round(x / step)
    const dy = Math.round(y / step)

    if (resize) {
      const width = unit(start.width + dx, start.width, 1, 25 - start.column)
      const height = unit(start.height + dy, start.height, 1, 48)
      figure.style.width = `${width * step}px`
      figure.style.height = `${height * step}px`
      drag.edit = {type: 'resize', width, height}
      return
    }

    const column = unit(start.column + dx, start.column, 1, 25 - start.width)
    const target = findDropTarget(event)
    if (target !== drag.target) {
      drag.target?.classList.remove('studio-preview-drop')
      target?.classList.add('studio-preview-drop')
      drag.target = target
    }
    const rowStart = target
      ? target.getBoundingClientRect().top + window.scrollY - Number(target.dataset.studioTop) * step
      : rect.top + drag.scroll - start.top * step
    const top = unit((rect.top + drag.scroll + y - rowStart) / step, 0, 0, 24)
    const offsetY = rowStart + top * step - rect.top - drag.scroll
    figure.style.transform = `translate(${(column - start.column) * step}px, ${offsetY}px)`
    drag.edit = {type: 'move', column, top, targetPath: target?.dataset.studioPath}
  })

  document.addEventListener('pointerup', (event) => {
    if (!drag || drag.pointer !== event.pointerId) return
    const {path, edit, start} = drag
    const changed = edit && (edit.targetPath || Object.entries(edit).some(([field, value]) =>
      Number.isInteger(value) && value !== start[field]))
    cancel()
    port.postMessage({mediaEdit: {path, ...(changed ? edit : {type: 'select'})}})
  })

  document.addEventListener('pointercancel', (event) => {
    if (drag?.pointer === event.pointerId) cancel()
  })
  document.addEventListener('lostpointercapture', (event) => {
    if (drag?.pointer === event.pointerId) cancel()
  })
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') cancel()
  })
  document.addEventListener('click', (event) => {
    const handle = event.target.closest('.studio-preview-move, .studio-preview-resize')
    if (handle && event.detail === 0) port.postMessage({mediaEdit: {
      type: 'select', path: handle.closest(selector)?.dataset.studioPath,
    }})
  })

  return {cancel, refresh}
}
