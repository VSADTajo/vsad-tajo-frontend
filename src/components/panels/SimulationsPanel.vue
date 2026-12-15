<template>
  <div class="simulations-container">
    <v-snackbar
      v-model="snackbar.visible"
      :color="snackbar.color"
      location="bottom center"
      :timeout="3500"
    >
      <div class="d-flex align-center gap-2">
        <v-icon class="pr-2">{{ snackbar.icon }}</v-icon>
        {{ snackbar.message }}
      </div>
    </v-snackbar>
    <div class="simulations-title">
      <v-row>
        <v-col cols="12" class="d-flex align-center justify-space-between">
          <h2 class="pl-4 pt-4">Simulaciones</h2>
          <div class="d-flex align-center mr-4 mt-4 gap-2">
            <v-tooltip text="Lista de simulaciones" location="bottom">
              <template #activator="{ props }">
                <v-btn
                  v-bind="props"
                  icon
                  color="primary"
                  density="comfortable"
                  class="mr-2"
                  :variant="simulationsStore.historyOpen ? 'flat' : 'tonal'"
                  @click="simulationsStore.toggleHistory()"
                >
                  <v-icon>mdi-history</v-icon>
                </v-btn>
              </template>
            </v-tooltip>
            <v-btn icon color="primary" density="comfortable" @click="goBack">
              <v-icon>{{ mdAndUp ? 'mdi-arrow-left' : 'mdi-arrow-down' }}</v-icon>
            </v-btn>
          </div>
        </v-col>
        <v-divider />
      </v-row>
    </div>

    <div class="simulations-body">
      <p class="px-4 py-2 font-weight-medium">Embalses</p>
      <SimulationsEmbalseList
        :embalses="embalses"
        :loading="loading"
        :selected-code="selectedCode ?? undefined"
        class="simulations-list"
        @select="selectEmbalse"
        @open="openDetail"
        @fly-to="flyToEmbalse"
      />
      <v-btn
        v-if="operations.length"
        v-show="!operationWindowOpen"
        class="mx-3 my-2"
        color="primary"
        variant="tonal"
        @click="openOperationWindow"
      >
        Operaciones ({{ operations.length }})
      </v-btn>
    </div>

    <Teleport defer to="#simulation-operation-layer">
      <section
        v-if="operationWindowOpen && (selectedEmbalse || operations.length)"
        ref="operationWindow"
        class="operation-window bg-surface rounded-lg elevation-8"
        role="dialog"
        aria-labelledby="simulation-operation-title"
        tabindex="-1"
        @keydown.esc.stop="closeOperationWindow"
      >
        <header class="operation-window-header">
          <h2 id="simulation-operation-title" class="text-h6">
            {{
              selectedEmbalse
                ? editingOperation
                  ? 'Editar Operación'
                  : 'Nueva Operación'
                : 'Nueva Simulación'
            }}
          </h2>
          <v-btn
            icon="mdi-close"
            variant="text"
            density="comfortable"
            aria-label="Cerrar ventana de operaciones"
            @click="closeOperationWindow"
          />
        </header>
        <div class="operation-window-body">
          <div v-if="selectedEmbalse" class="operation-window-column">
            <SimulationsSimulateForm
              :key="selectedEmbalse.stationCode"
              :embalse="selectedEmbalse"
              :initial-value="editingOperation"
              @simulate="onSimulate"
            />
          </div>
          <div class="operation-window-column">
            <h3 v-if="selectedEmbalse" class="text-subtitle-1 mb-2">Nueva Simulación</h3>
            <SimulationsOperationsList
              :operations="operations"
              :loading="isCreating"
              :description="simulationDescription"
              @edit="onEditOperation"
              @delete="onDeleteOperation"
              @create-simulation="onCreateSimulation"
              @update:description="simulationDescription = $event"
            />
          </div>
        </div>
      </section>
    </Teleport>
  </div>
</template>

<script lang="ts" setup>
  import { nextTick, onMounted, onUnmounted, ref, computed, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useDisplay } from 'vuetify'
  import { getEmbalseStationsService, type StationByCodeResponse } from '@/services/general'
  import { createSimulationService } from '@/services/simulations'
  import { useLayersStore } from '@/stores/layersStore'
  import { useMapStore } from '@/stores/mapStore'
  import { useSimulationsStore } from '@/stores/simulationsStore'
  import type { SimulationOperation } from '@/types/Simulations'
  import SimulationsEmbalseList from './simulationsPanel/SimulationsEmbalseList.vue'
  import SimulationsSimulateForm from './simulationsPanel/SimulationsSimulateForm.vue'
  import SimulationsOperationsList from './simulationsPanel/SimulationsOperationsList.vue'
  import { useNavigation } from '@/composables/useNavigation'

  const { mdAndUp } = useDisplay()
  const route = useRoute()
  const router = useRouter()
  const { closeSection } = useNavigation()
  const layersStore = useLayersStore()
  const mapStore = useMapStore()
  const simulationsStore = useSimulationsStore()

  const loading = ref(true)
  const isCreating = ref(false)
  const snackbar = ref({ visible: false, message: '', color: 'success', icon: '' })
  const embalses = ref<StationByCodeResponse[]>([])
  const selectedCode = ref<string | null>(null)
  const operationWindowOpen = ref(false)
  const operationWindow = ref<HTMLElement | null>(null)
  const operations = ref<SimulationOperation[]>([])
  const editingIndex = ref<number | null>(null)
  const simulationDescription = ref('')
  let windowOpener: HTMLElement | null = null

  const selectedEmbalse = computed(
    () => embalses.value.find((e) => e.stationCode === selectedCode.value) ?? null
  )

  const editingOperation = computed(() =>
    editingIndex.value != null ? (operations.value[editingIndex.value] ?? null) : null
  )

  watch(operationWindow, (window) => window?.focus({ preventScroll: true }), { flush: 'post' })

  function openOperationWindow() {
    if (operationWindowOpen.value) return
    const activeElement = document.activeElement
    windowOpener = activeElement instanceof HTMLElement ? activeElement : null
    operationWindowOpen.value = true
  }

  function closeOperationWindow() {
    const hadFocus = operationWindow.value?.contains(document.activeElement)
    const opener = windowOpener
    operationWindowOpen.value = false
    selectedCode.value = null
    editingIndex.value = null
    windowOpener = null
    if (hadFocus && opener) void nextTick(() => opener.focus({ preventScroll: true }))
  }

  function selectEmbalse(code: string | null) {
    if (code === null) {
      closeOperationWindow()
      return
    }

    selectedCode.value = code
    editingIndex.value = null
    openOperationWindow()
  }

  function onSimulate(op: SimulationOperation) {
    if (editingIndex.value != null) {
      operations.value[editingIndex.value] = op
      editingIndex.value = null
    } else {
      operations.value.push(op)
    }
  }

  function onEditOperation(i: number) {
    const operation = operations.value[i]
    if (!operation) return
    selectEmbalse(operation.stationCode)
    editingIndex.value = i
  }

  function onDeleteOperation(i: number) {
    operations.value.splice(i, 1)
    if (editingIndex.value === i) {
      editingIndex.value = null
    } else if (editingIndex.value != null && editingIndex.value > i) {
      editingIndex.value--
    }
    if (!operations.value.length && !selectedEmbalse.value) closeOperationWindow()
  }

  async function onCreateSimulation() {
    isCreating.value = true
    try {
      await createSimulationService({
        modmeteo: 'BOTH',
        description: simulationDescription.value || undefined,
        maneuvers: operations.value.map((op) => ({
          reservoirCode: op.stationCode,
          outputFlowValue: op.caudalSalida,
          startDate: op.fechaInicio.toISOString(),
          endDate: op.fechaFin.toISOString(),
        })),
      })
      operations.value = []
      simulationDescription.value = ''
      closeOperationWindow()
      simulationsStore.notifySimulationCreated()
      snackbar.value = {
        visible: true,
        message: 'Simulación creada correctamente',
        color: 'success',
        icon: 'mdi-check-circle-outline',
      }
    } catch {
      snackbar.value = {
        visible: true,
        message: 'Error creando simulación',
        color: 'error',
        icon: 'mdi-alert-circle-outline',
      }
    } finally {
      isCreating.value = false
    }
  }

  watch(
    () => simulationsStore.mapClickedStationCode,
    (code) => {
      if (code === null) return
      selectEmbalse(selectedCode.value === code ? null : code)
      simulationsStore.consumeMapStationClick()
    }
  )

  watch(
    () => simulationsStore.isSimulationActive,
    (active) => {
      if (active) {
        closeOperationWindow()
        layersStore.applySimulationsWithAforoPreset()
      } else {
        layersStore.applySimulationsPreset()
      }
    }
  )

  onMounted(async () => {
    simulationsStore.setPanelActive(true)
    layersStore.applySimulationsPreset()
    try {
      embalses.value = await getEmbalseStationsService()
    } finally {
      loading.value = false
    }
  })

  onUnmounted(() => {
    simulationsStore.setPanelActive(false)
    layersStore.resetStationLayers()
  })

  function openDetail(code: string) {
    router.replace({ query: { ...route.query, station: code } })
  }

  function flyToEmbalse(code: string) {
    const embalse = embalses.value.find((e) => e.stationCode === code)
    if (embalse?.latitude != null && embalse?.longitude != null) {
      mapStore.requestFlyTo(embalse.latitude, embalse.longitude, { zoom: 13 })
    }
  }

  function goBack() {
    closeSection()
  }
</script>

<style scoped>
  .simulations-container {
    height: 100%;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .simulations-body {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    padding-top: 16px;
  }

  .simulations-list {
    flex: 1 1 0;
    min-height: 0;
  }

  .operation-window {
    display: flex;
    flex-direction: column;
    width: min(100%, 50rem);
    max-height: 100%;
    min-height: 0;
    pointer-events: auto;
  }

  .operation-window-header {
    display: flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 16px;
    border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  }

  .operation-window-body {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
    align-items: start;
    gap: 16px;
    min-height: 0;
    overflow-y: auto;
    padding: 16px;
  }

  .operation-window-column {
    min-width: 0;
  }
</style>
