import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { defineComponent, h, nextTick, ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { getEmbalseStationsService } from '@/services/general'
import { useSimulationsStore } from '@/stores/simulationsStore'
import type { SimulationOperation } from '@/types/Simulations'
import SimulationsPanel from './SimulationsPanel.vue'
import SimulationsEmbalseList from './simulationsPanel/SimulationsEmbalseList.vue'
import SimulationsOperationsList from './simulationsPanel/SimulationsOperationsList.vue'
import SimulationsSimulateForm from './simulationsPanel/SimulationsSimulateForm.vue'

vi.mock('vuetify', () => ({ useDisplay: () => ({ mdAndUp: ref(true) }) }))
vi.mock('@/services/general', () => ({ getEmbalseStationsService: vi.fn() }))
vi.mock('@/services/simulations', () => ({
  createSimulationService: vi.fn(),
  getSimulationResultsService: vi.fn(),
}))

const stations = [
  { stationCode: 'E_25', name: 'Cazalegas' },
  { stationCode: 'E_65', name: 'Azud de Hervás' },
].map((station) => ({
  ...station,
  id: station.stationCode,
  stationType: 'EMBALSE',
  latitude: null,
  longitude: null,
}))

const buttonStub = defineComponent({
  setup(_, { slots }) {
    return () => h('button', slots.default?.())
  },
})

enableAutoUnmount(afterEach)
let mapLayer: HTMLElement

beforeEach(() => {
  vi.mocked(getEmbalseStationsService).mockResolvedValue(stations)
  mapLayer = document.createElement('div')
  mapLayer.id = 'simulation-operation-layer'
  document.body.append(mapLayer)
})

afterEach(() => mapLayer.remove())

async function mountPanel() {
  const pinia = createPinia()
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/simulaciones', component: { render: () => null } }],
  })
  await router.push('/simulaciones')

  const panel = mount(SimulationsPanel, {
    global: {
      plugins: [pinia, router],
      stubs: {
        SimulationsEmbalseList: true,
        SimulationsOperationsList: true,
        SimulationsSimulateForm: true,
        'v-btn': buttonStub,
        'v-col': true,
        'v-divider': true,
        'v-icon': true,
        'v-row': true,
        'v-snackbar': true,
        'v-tooltip': true,
      },
    },
  })
  await flushPromises()
  return { panel, store: useSimulationsStore(pinia) }
}

describe('simulation operation window', () => {
  it('opens above the map from the list or marker while keeping the list in the drawer', async () => {
    const { panel, store } = await mountPanel()
    const list = panel.getComponent(SimulationsEmbalseList)
    list.vm.$emit('select', 'E_25')
    await nextTick()

    expect(mapLayer.querySelector('[role="dialog"]')?.textContent).toContain('Nueva Operación')
    expect(panel.element.querySelector('[role="dialog"]')).toBeNull()
    expect(panel.element.contains(list.element)).toBe(true)
    expect(panel.getComponent(SimulationsSimulateForm).props('embalse')).toEqual(stations[0])

    store.notifyMapStationClick('E_65')
    await nextTick()
    expect(list.props('selectedCode')).toBe('E_65')
    expect(panel.getComponent(SimulationsSimulateForm).props('embalse')).toEqual(stations[1])
  })

  it('keeps operations after closing and reopens the correct reservoir when editing', async () => {
    const { panel } = await mountPanel()
    const list = panel.getComponent(SimulationsEmbalseList)
    list.vm.$emit('select', 'E_25')
    await nextTick()

    const operation: SimulationOperation = {
      caudalSalida: 3,
      fechaInicio: new Date('2026-12-15T12:00:00'),
      fechaFin: new Date('2026-12-15T13:00:00'),
      stationCode: 'E_25',
      stationName: 'Cazalegas',
    }
    panel.getComponent(SimulationsSimulateForm).vm.$emit('simulate', operation)
    await nextTick()
    mapLayer
      .querySelector<HTMLButtonElement>('[aria-label="Cerrar ventana de operaciones"]')
      ?.click()
    await nextTick()
    expect(mapLayer.querySelector('[role="dialog"]')).toBeNull()

    const reopen = panel.findAll('button').find((button) => button.text() === 'Operaciones (1)')
    expect(reopen?.isVisible()).toBe(true)
    await reopen?.trigger('click')
    expect(panel.getComponent(SimulationsOperationsList).props('operations')).toEqual([operation])

    list.vm.$emit('select', 'E_65')
    await nextTick()
    panel.getComponent(SimulationsOperationsList).vm.$emit('edit', 0)
    await nextTick()

    const form = panel.getComponent(SimulationsSimulateForm)
    expect(form.props('embalse')).toEqual(stations[0])
    expect(form.props('initialValue')).toEqual(operation)
  })
})
