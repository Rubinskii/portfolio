import '@sanity/visual-editing-standalone/styles.css'
import {createDataAttribute, enableVisualEditing} from '@sanity/visual-editing-standalone'

export function editAttribute(options) {
  return createDataAttribute(options).toString()
}

export function startVisualEditing(refresh) {
  return enableVisualEditing({
    refresh: () => refresh(),
    history: {
      subscribe(navigate) {
        function notify() {
          navigate({type: 'push', url: location.pathname + location.search + location.hash})
        }
        window.addEventListener('popstate', notify)
        window.addEventListener('hashchange', notify)
        return () => {
          window.removeEventListener('popstate', notify)
          window.removeEventListener('hashchange', notify)
        }
      },
      update({url}) {
        const target = new URL(url, location.origin)
        if (target.origin === location.origin && target.href !== location.href) location.assign(target.href)
      },
    },
  })
}
