import { Delta } from '@vueup/vue-quill'

const INLINE_TAGS = { bold: 'strong', italic: 'em', underline: 'u' }
const SAFE_LINK = /^(https?:|mailto:|tel:)/i

const renderText = (text, attributes = {}) => {
  let node = document.createTextNode(text)
  const wrap = (tag) => {
    const element = document.createElement(tag)
    element.append(node)
    node = element
    return element
  }

  Object.entries(INLINE_TAGS).forEach(([format, tag]) => {
    if (attributes[format]) wrap(tag)
  })
  if (SAFE_LINK.test(attributes.link)) wrap('a').href = attributes.link
  return node
}

/**
 * Returns a card or category description as HTML. Studies saved before the
 * editor was set to HTML still hold Quill Deltas (`{ ops: [...] }`), so those
 * are converted to the markup the editor produces.
 */
export function descriptionToHtml(description) {
  if (typeof description === 'string') return description
  if (!Array.isArray(description?.ops)) return ''

  const root = document.createElement('div')
  new Delta(description.ops).eachLine((line, { list }) => {
    const block = document.createElement(list ? 'li' : 'p')
    line.ops.forEach(({ insert, attributes }) => {
      if (typeof insert === 'string') {
        block.append(renderText(insert, attributes))
      }
    })

    if (!list) {
      root.append(block)
      return
    }
    // Quill keeps every list in an <ol> and marks the type on each item.
    block.dataset.list = list
    if (root.lastElementChild?.tagName !== 'OL') {
      root.append(document.createElement('ol'))
    }
    root.lastElementChild.append(block)
  })

  return root.textContent.trim() ? root.innerHTML : ''
}
