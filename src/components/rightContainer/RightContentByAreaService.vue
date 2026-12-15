<template>
  <StationStickyHeader
    :feature="displayFeature"
    :loading="loadingFeature"
    :header-style="topHeaderStyle"
    @close="closeDrawer"
  >
    <v-chip
      v-if="selectedRouteValue"
      prepend-icon="mdi-shape"
      variant="tonal"
      color="white"
      size="small"
      class="font-weight-bold"
    >
      {{ kindLabel }}
    </v-chip>
  </StationStickyHeader>

  <v-tabs
    v-if="!loadingFeature && selectedRouteValue && hasPrecipAreal"
    v-model="selectedTab"
    class="bg-surface"
  >
    <v-tab value="precipitacion">Precipitación Areal</v-tab>
    <v-tab value="estaciones">Estaciones</v-tab>
  </v-tabs>

  <v-card class="pa-2 bg-background" elevation="2">
    <v-progress-linear v-if="loadingFeature" indeterminate />

    <template v-if="loadingFeature">
      <div class="pa-4">
        <v-skeleton-loader type="heading" height="28" class="mb-2" />
        <v-skeleton-loader type="text" height="18" class="mb-2" />
        <v-skeleton-loader type="list-item" class="mb-2" />
      </div>
    </template>

    <template v-else-if="selectedRouteValue">
      <v-card-text>
        <v-row>
          <v-col cols="12" sm="4">
            <v-card>
              <MapDetail
                :type="mapType"
                :stations="mapDetailStations"
                :selected-station-code="selectedStationCode"
                :hovered-station-code="hoveredStationCode"
                @update:selected-station-code="selectedStationCode = $event"
                @update:hovered-station-code="hoveredStationCode = $event"
              />
            </v-card>
          </v-col>

          <v-col cols="12" sm="8">
            <template v-if="hasPrecipAreal">
              <v-window v-model="selectedTab">
                <v-window-item value="precipitacion">
                  <v-card>
                    <PrecipitationsChart
                      :data="precipArealData"
                      :height="460"
                      :loading="loadingPrecipAreal"
                      mode="precipitations"
                      class="bg-surface border-radius-4"
                    />
                  </v-card>
                </v-window-item>

                <v-window-item value="estaciones">
                  <v-card>
                    <ByAreaStationsTable
                      :stations="stations"
                      :loading="loadingStations"
                      :selected-station-code="selectedStationCode"
                      :hovered-station-code="hoveredStationCode"
                      @update:selected-station-code="selectedStationCode = $event"
                      @update:hovered-station-code="hoveredStationCode = $event"
                    />
                  </v-card>
                </v-window-item>
              </v-window>
            </template>

            <v-card v-else>
              <ByAreaStationsTable
                :stations="stations"
                :loading="loadingStations"
                :height="380"
                :selected-station-code="selectedStationCode"
                :hovered-station-code="hoveredStationCode"
                @update:selected-station-code="selectedStationCode = $event"
                @update:hovered-station-code="hoveredStationCode = $event"
              />
            </v-card>
          </v-col>
        </v-row>

        <v-row
          v-if="hasPrecipAreal && selectedTab === 'precipitacion'"
          class="mt-2"
          align="stretch"
        >
          <v-col cols="12" sm="3" class="d-flex flex-column">
            <ContentObservedData
              class="flex-grow-1"
              active-tab="precipitaciones"
              :loading="loadingPrecipAreal"
              :precipitations-historical="precipArealData.historical"
              :accum-days="3"
            />
          </v-col>
          <v-col cols="12" sm="6" class="d-flex flex-column">
            <ContentSaihCaudalMatrix
              class="flex-grow-1"
              :forecast-harmonie="precipArealData.forecastHarmonie"
              :forecast-epsat="precipArealData.forecastEpsat"
              :observed="precipArealData.historical"
              :days="6"
              :loading="loadingPrecipAreal"
              :no-thresholds="true"
              title="Matriz de precipitación (6 dias / 6h)"
            />
          </v-col>
          <v-col cols="12" sm="3" class="d-flex flex-column">
            <ContentSaihPredictionsLatest
              class="flex-grow-1"
              active-tab="precipitaciones"
              :loading="loadingPrecipAreal"
              :loading-harmonie="loadingPrecipAreal"
              :loading-eps="loadingPrecipAreal"
              :hide-date-selector="true"
              :precipitations-forecast-harmonie="precipArealData.forecastHarmonie"
              :precipitations-forecast-epstat="precipArealData.forecastEpsat"
            />
          </v-col>
        </v-row>

        <v-row v-if="!hasPrecipAreal || selectedTab === 'estaciones'" class="mt-2">
          <v-col cols="12">
            <v-card class="pa-2 bg-background" elevation="2">
              <template
                v-if="
                  (selectedSeries === 'caudal' && !!selectedStationCode) ||
                  (isFileMode && !!selectedStationCode) ||
                  loadingChart ||
                  selectedChartData
                "
              >
                <v-card-title class="text-subtitle-1 font-weight-bold pb-0">
                  {{
                    selectedSeries === 'caudal'
                      ? `Caudal - ${selectedStationName}`
                      : `Precipitación - ${selectedStationName}`
                  }}
                </v-card-title>

                <v-card-text class="bg-surface mt-2 border-radius-4" elevation="2">
                  <template v-if="isFileMode">
                    <ContentLocalFileHidrograma
                      v-if="selectedSeries === 'caudal'"
                      :is-embalse="isEmbalseForChart"
                      :thresholds="currentStationThresholds"
                      :predictions="localSelectedStation?.predictionsCaudal"
                      :volumen-predictions="localSelectedStation?.predictionsVolumen"
                      :station-code="selectedStationCode ?? undefined"
                    />
                    <ContentLocalFilePrecipitaciones
                      v-else
                      :thresholds="currentStationThresholds"
                      :predictions="localSelectedStation?.predictionsPrecipitacion"
                    />
                  </template>

                  <template v-else>
                    <template v-if="selectedSeries === 'caudal'">
                      <template v-if="isEmbalseForChart">
                        <v-tabs v-model="selectedEmbalseChartTab" density="compact" class="mb-3">
                          <v-tab v-if="hasCaudalNamAvailable" value="caudalEntradaNAM">
                            Caudal Entr. NAM
                          </v-tab>
                          <v-tab v-if="hasCaudalNamAvailable" value="caudalSalidaNAM">
                            Caudal Sal. NAM
                          </v-tab>
                          <v-tab v-if="hasCaudalNamAvailable" value="volumenNAM">Volumen NAM</v-tab>
                          <v-tab v-if="hasCaudalMikeAvailable" value="caudalEntradaMIKE">
                            Caudal Entr. MIKE
                          </v-tab>
                          <v-tab v-if="hasCaudalMikeAvailable" value="caudalSalidaMIKE">
                            Caudal Sal. MIKE
                          </v-tab>
                          <v-tab v-if="hasCaudalMikeAvailable" value="volumenMIKE">
                            Volumen MIKE
                          </v-tab>
                        </v-tabs>

                        <div class="chart-tab-root">
                          <div
                            :class="[
                              'chart-tab-panel',
                              {
                                'chart-tab-panel--hidden':
                                  selectedEmbalseChartTab !== 'caudalEntradaNAM',
                              },
                            ]"
                          >
                            <ForecastChartNew
                              v-if="mountedTabs.has('caudalEntradaNAM')"
                              :data="caudalEntradaChartData"
                              :is-embalse="true"
                              :height="470"
                              :loading="loadingCaudales"
                              :thresholds="currentStationThresholds"
                              :hide-caudal-thresholds="true"
                              :focus-threshold-request="thresholdFocusRequest"
                              @focus-threshold-complete="handleThresholdFocusComplete"
                            />
                          </div>
                          <div
                            :class="[
                              'chart-tab-panel',
                              'chart-tab-overlay',
                              {
                                'chart-tab-panel--hidden':
                                  selectedEmbalseChartTab !== 'caudalSalidaNAM',
                              },
                            ]"
                          >
                            <ForecastChartNew
                              v-if="mountedTabs.has('caudalSalidaNAM')"
                              :data="caudalSalidaChartData"
                              :is-embalse="true"
                              :height="470"
                              :loading="loadingCaudales"
                              :thresholds="currentStationThresholds"
                              :focus-threshold-request="thresholdFocusRequest"
                              @focus-threshold-complete="handleThresholdFocusComplete"
                            />
                          </div>
                          <div
                            :class="[
                              'chart-tab-panel',
                              'chart-tab-overlay',
                              {
                                'chart-tab-panel--hidden': selectedEmbalseChartTab !== 'volumenNAM',
                              },
                            ]"
                          >
                            <ForecastChartNew
                              v-if="mountedTabs.has('volumenNAM')"
                              :data="volumenOnlyChartData"
                              :is-embalse="true"
                              :volume-only="true"
                              :height="470"
                              :loading="loadingCaudales || loadingResguardos"
                              :thresholds="currentStationThresholds"
                              :focus-threshold-request="thresholdFocusRequest"
                              @focus-threshold-complete="handleThresholdFocusComplete"
                            />
                          </div>
                          <div
                            :class="[
                              'chart-tab-panel',
                              'chart-tab-overlay',
                              {
                                'chart-tab-panel--hidden':
                                  selectedEmbalseChartTab !== 'caudalEntradaMIKE',
                              },
                            ]"
                          >
                            <ForecastChartNew
                              v-if="mountedTabs.has('caudalEntradaMIKE')"
                              :data="mikeChartData"
                              :is-embalse="true"
                              :height="470"
                              :loading="loadingCaudales"
                              :thresholds="currentStationThresholds"
                              :hide-caudal-thresholds="true"
                              :focus-threshold-request="thresholdFocusRequest"
                              @focus-threshold-complete="handleThresholdFocusComplete"
                            />
                          </div>
                          <div
                            :class="[
                              'chart-tab-panel',
                              'chart-tab-overlay',
                              {
                                'chart-tab-panel--hidden':
                                  selectedEmbalseChartTab !== 'caudalSalidaMIKE',
                              },
                            ]"
                          >
                            <ForecastChartNew
                              v-if="mountedTabs.has('caudalSalidaMIKE')"
                              :data="caudalSalidaChartData"
                              :is-embalse="true"
                              :height="470"
                              :loading="loadingCaudales"
                              :thresholds="currentStationThresholds"
                              :focus-threshold-request="thresholdFocusRequest"
                              @focus-threshold-complete="handleThresholdFocusComplete"
                            />
                          </div>
                          <div
                            :class="[
                              'chart-tab-panel',
                              'chart-tab-overlay',
                              {
                                'chart-tab-panel--hidden':
                                  selectedEmbalseChartTab !== 'volumenMIKE',
                              },
                            ]"
                          >
                            <ForecastChartNew
                              v-if="mountedTabs.has('volumenMIKE')"
                              :data="mikeVolumenChartData"
                              :is-embalse="true"
                              :volume-only="true"
                              :height="470"
                              :loading="loadingCaudales || loadingResguardos"
                              :thresholds="currentStationThresholds"
                              :focus-threshold-request="thresholdFocusRequest"
                              @focus-threshold-complete="handleThresholdFocusComplete"
                            />
                          </div>
                        </div>
                      </template>

                      <template v-else>
                        <v-tabs v-model="selectedCaudalTypeChartTab" density="compact" class="mb-3">
                          <v-tab v-if="hasCaudalNamAvailable" value="nam">NAM</v-tab>
                          <v-tab v-if="hasCaudalMikeAvailable" value="mike">MIKE</v-tab>
                          <v-tab
                            v-if="
                              hasRole('admin') && hasCaudalNamAvailable && hasCaudalMikeAvailable
                            "
                            value="combined"
                          >
                            NAM + MIKE
                          </v-tab>
                        </v-tabs>
                        <div class="chart-tab-root">
                          <div
                            :class="[
                              'chart-tab-panel',
                              { 'chart-tab-panel--hidden': selectedCaudalTypeChartTab !== 'nam' },
                            ]"
                          >
                            <ForecastChartNew
                              v-if="mountedTabs.has('nam')"
                              :data="caudalChartData"
                              :loading="loadingCaudales"
                              :thresholds="currentStationThresholds"
                              :height="470"
                              :focus-threshold-request="thresholdFocusRequest"
                              @focus-threshold-complete="handleThresholdFocusComplete"
                            />
                          </div>
                          <div
                            :class="[
                              'chart-tab-panel',
                              'chart-tab-overlay',
                              { 'chart-tab-panel--hidden': selectedCaudalTypeChartTab !== 'mike' },
                            ]"
                          >
                            <ForecastChartNew
                              v-if="mountedTabs.has('mike')"
                              :data="mikeChartData"
                              :loading="loadingCaudales"
                              :thresholds="currentStationThresholds"
                              :height="470"
                              :focus-threshold-request="thresholdFocusRequest"
                              @focus-threshold-complete="handleThresholdFocusComplete"
                            />
                          </div>
                          <div
                            :class="[
                              'chart-tab-panel',
                              'chart-tab-overlay',
                              {
                                'chart-tab-panel--hidden':
                                  selectedCaudalTypeChartTab !== 'combined',
                              },
                            ]"
                          >
                            <CombinedNamMikeChart
                              v-if="mountedTabs.has('combined')"
                              :historical="caudalHistorical"
                              :nam-harmonie="caudalForecastHarmonie"
                              :nam-eps="caudalForecastEpstat"
                              :mike-harmonie="mikeForecastHarmonie"
                              :mike-eps="mikeForecastEpsat"
                              :thresholds="currentStationThresholds"
                              :loading="loadingCaudales"
                              :height="470"
                              :focus-threshold-request="thresholdFocusRequest"
                              @focus-threshold-complete="handleThresholdFocusComplete"
                            />
                          </div>
                        </div>
                      </template>
                    </template>

                    <div v-else>
                      <v-tabs v-model="selectedPrecipChartTab" class="bg-surface px-2">
                        <v-tab value="precipitaciones">Precipitaciones</v-tab>
                        <v-tab value="acumuladas">Acumuladas</v-tab>
                      </v-tabs>

                      <v-window v-model="selectedPrecipChartTab" class="flex-grow-1">
                        <v-window-item value="precipitaciones" class="h-100">
                          <v-sheet class="pa-2 h-100 d-flex flex-column">
                            <PrecipitationsChart
                              :data="selectedChartData ?? {}"
                              :height="450"
                              :loading="loadingChart"
                              mode="precipitations"
                            />
                          </v-sheet>
                        </v-window-item>

                        <v-window-item value="acumuladas" class="h-100">
                          <v-sheet class="pa-2 h-100 d-flex flex-column">
                            <PrecipAccumulatedTimeSeriesChart
                              :precipitations-historical="selectedChartData?.historical"
                              :precipitations-forecast-harmonie="
                                selectedChartData?.forecastHarmonie
                              "
                              :precipitations-forecast-epstat="selectedChartData?.forecastEpsat"
                              :height="450"
                              :loading="loadingChart"
                            />
                          </v-sheet>
                        </v-window-item>
                      </v-window>
                    </div>
                  </template>
                </v-card-text>
              </template>

              <v-card-text
                v-else
                class="bg-surface mt-2 d-flex align-center justify-center text-medium-emphasis"
                style="height: 360px"
              >
                Selecciona una estación en la tabla para ver su gráfica.
              </v-card-text>
            </v-card>
          </v-col>
        </v-row>
      </v-card-text>
    </template>
  </v-card>
</template>

<script lang="ts" setup>
  import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import type {
    DataStationPrediction,
    PredictionTypeName,
    StationPrediction,
  } from '@/types/Predictions'
  import {
    useSubcuencaSelectionBus,
    type SubcuencaSeriesMode,
  } from '@/composables/useSubcuencaSelectionBus'
  import { useAuth } from '@/composables/useAuth'
  import ForecastChartNew from '../charts/ForecastChartNew.vue'
  import PrecipitationsChart from '../charts/PrecipitationsChart.vue'
  import PrecipAccumulatedTimeSeriesChart from '../charts/PrecipAccumulatedTimeSeriesChart.vue'
  import CombinedNamMikeChart from '../charts/CombinedNamMikeChart.vue'
  import { useCaudalPredictions } from '@/composables/useCaudalPredictions'
  import { useResguardos } from '@/composables/useResguardos'
  import MapDetail from './MapDetail.vue'
  import ByAreaStationsTable from './ByAreaStationsTable.vue'
  import StationStickyHeader from './StationStickyHeader.vue'
  import ContentObservedData from './ContentSaih/ContentObservedData.vue'
  import ContentSaihPredictionsLatest from './ContentSaih/ContentSaihPredictionsLatest.vue'
  import ContentSaihCaudalMatrix from './ContentSaih/ContentSaihCaudalMatrix.vue'
  import ContentLocalFileHidrograma from './ContentLocalFileHidrograma.vue'
  import ContentLocalFilePrecipitaciones from './ContentLocalFilePrecipitaciones.vue'
  import { getWFSFeatureById } from '@/services/geoserver'
  import { dynamicLayersConfig } from '@/config/layers.config'
  import type { WFSLayerConfig } from '@/types/Layers'
  import type { StationData } from '@/utils/stationsToGeoJSON'
  import {
    getAvailablePredictionsService,
    getHistoricalPredictionService,
    getPredictionsService,
  } from '@/services/predictions'
  import { getStationsByAreaService } from '@/services/general'
  import type { PredictionResult } from '@/types/Predictions'
  import { getArealPrecipitationService } from '@/services/arealPrecipitation'
  import type { ArealPrecipResponse, ArealPrecipSeries } from '@/types/ArealPrecipitation'
  import { useLocalArealFileStore } from '@/stores/localArealFileStore'
  import { useLocalFileStore } from '@/stores/localFileStore'
  import { filterStationsInsideFeature } from '@/utils/filterStationsInArea'
  import {
    subcuencasStyle,
    sistemas10Style,
    zonasexplStyle,
    zonasmeteoalertaStyle,
  } from '@/config/styles/layerStyles'

  const props = withDefaults(
    defineProps<{
      kind?: 'subcuenca' | 'sistema' | 'zona' | 'meteoalerta' | 'comarca'
    }>(),
    { kind: 'subcuenca' }
  )

  const route = useRoute()
  const router = useRouter()
  const { hasRole } = useAuth()
  const selectionBus = useSubcuencaSelectionBus()
  const localArealFileStore = useLocalArealFileStore()
  const localFileStore = useLocalFileStore()

  // ── State ─────────────────────────────────────────────────────────────────

  const loadingFeature = ref(false)
  const loadingStations = ref(false)
  const loadingChart = ref(false)

  const feature = ref<GeoJSON.Feature | null>(null)
  const stations = ref<StationData[]>([])

  // MapDetail only shows station markers on the "Estaciones" tab — while
  // viewing "Precipitación Areal" the mini-map should show just the polygon.
  const mapDetailStations = computed<StationData[]>(() =>
    hasPrecipAreal.value && selectedTab.value === 'precipitacion' ? [] : stations.value
  )

  // Any local file loaded (stations or areal) puts the whole app in
  // "reading from file" mode — this area's station table/map shouldn't fall
  // back to live data either: show the file's own stations if there are
  // any, otherwise none at all (never the live API).
  const isFileMode = computed(() => localFileStore.hasStations || localArealFileStore.hasAreas)

  // The selected row/marker's own file data, used to feed the local-file
  // chart components directly instead of useCaudalPredictions/fetchChartData
  // (both of which only know how to hit the live API).
  const localSelectedStation = computed(() =>
    isFileMode.value
      ? localFileStore.stations.find((s) => s.stationCode === selectedStationCode.value)
      : undefined
  )

  const selectedStationCode = ref<string | null>(null)
  const hoveredStationCode = ref<string | null>(null)
  const selectedChartData = ref<DataStationPrediction | null>(null)

  const selectedTab = ref<'precipitacion' | 'estaciones'>('precipitacion')
  const selectedSeries = ref<SubcuencaSeriesMode>('caudal')
  const selectedPrecipChartTab = ref<'precipitaciones' | 'acumuladas'>('precipitaciones')
  const selectedStationName = ref('')
  const selectedEmbalseChartTab = ref<
    | 'caudalEntradaNAM'
    | 'caudalSalidaNAM'
    | 'caudalEntradaMIKE'
    | 'caudalSalidaMIKE'
    | 'volumenNAM'
    | 'volumenMIKE'
  >('caudalEntradaNAM')
  const selectedCaudalTypeChartTab = ref<'nam' | 'mike' | 'combined'>('nam')
  const mountedTabs = reactive(new Set<string>(['caudalEntradaNAM', 'nam']))
  const thresholdFocusRequest = ref<null>(null)

  let stationsRequestId = 0
  let chartFetchId = 0

  // ── Computeds ─────────────────────────────────────────────────────────────

  const routeKey = computed(() => {
    if (props.kind === 'sistema') return 'sistema'
    if (props.kind === 'zona') return 'zona'
    if (props.kind === 'meteoalerta') return 'meteoalerta'
    if (props.kind === 'comarca') return 'comarca'
    return 'subcuenca'
  })

  const selectedRouteValue = computed(() => {
    const value = route.query[routeKey.value]
    return typeof value === 'string' ? value : undefined
  })

  const hasPrecipAreal = computed(
    () => props.kind === 'subcuenca' || props.kind === 'sistema' || props.kind === 'meteoalerta'
  )

  const kindLabel = computed(() => {
    if (props.kind === 'sistema') return 'Sistema'
    if (props.kind === 'zona') return 'Zona'
    if (props.kind === 'meteoalerta') return 'Zonas Meteoalerta'
    return 'Subcuenca'
  })

  const mapType = computed(() => {
    if (props.kind === 'sistema') return 'sistemas10'
    if (props.kind === 'zona') return 'zonasexpl'
    if (props.kind === 'meteoalerta') return 'meteoalerta'
    return 'subcuencas'
  })

  const wfsFieldName = computed(() => {
    if (props.kind === 'sistema') return 'sistema'
    if (props.kind === 'meteoalerta') return 'cod_z'
    if (props.kind === 'zona') return 'ogc_fid'
    return 'code'
  })

  const layerConfig = computed(() => {
    const idMap: Record<string, string> = {
      sistema: 'sistemas10',
      zona: 'zonasexpl',
      meteoalerta: 'meteoalerta',
      subcuenca: 'subcuencas',
    }
    return dynamicLayersConfig.find((l) => l.id === idMap[props.kind]) as WFSLayerConfig | undefined
  })

  const headerBaseColor = computed(() => {
    if (props.kind === 'sistema') return sistemas10Style.normal.fillColor ?? '#000000'
    if (props.kind === 'zona') return zonasexplStyle.normal.fillColor ?? '#000000'
    if (props.kind === 'meteoalerta') return zonasmeteoalertaStyle.normal.fillColor ?? '#000000'
    return subcuencasStyle.normal.fillColor ?? '#000000'
  })

  function hexToRgb(hex: string): [number, number, number] {
    const value = hex.replace('#', '')
    const full =
      value.length === 3
        ? value
            .split('')
            .map((c) => c + c)
            .join('')
        : value
    const num = Number.parseInt(full, 16)
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255]
  }

  function darkenHex(hex: string, factor: number): string {
    const [r, g, b] = hexToRgb(hex)
    const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)))
    return `rgb(${clamp(r * factor)}, ${clamp(g * factor)}, ${clamp(b * factor)})`
  }

  const topHeaderStyle = computed(() => {
    const base = headerBaseColor.value
    const dark = darkenHex(base, 0.72)
    return { background: `linear-gradient(135deg, ${base} 0%, ${dark} 100%)` }
  })

  const displayFeature = computed<GeoJSON.Feature | null>(() => {
    if (!feature.value) return null
    const p = (feature.value.properties ?? {}) as Record<string, unknown>
    let codigo: string
    let nombre: string
    if (props.kind === 'sistema') {
      codigo = String(p.fid ?? selectedRouteValue.value ?? '')
      nombre = String(p.sistema ?? '')
    } else if (props.kind === 'zona') {
      codigo = String(p.nombre ?? selectedRouteValue.value ?? '')
      nombre = ''
    } else if (props.kind === 'meteoalerta') {
      codigo = String(p.nom_z ?? selectedRouteValue.value ?? '')
      nombre = ''
    } else {
      codigo = String(p.code ?? selectedRouteValue.value ?? '')
      nombre = String(p.name ?? '')
    }
    let extraProps: Record<string, unknown> = {}
    if (props.kind === 'sistema' || props.kind === 'zona') {
      extraProps = { area: p.areakm2 ?? undefined, perimetro: p.perkm ?? undefined }
    } else if (props.kind === 'meteoalerta') {
      extraProps = {
        area: p.area_km2 ?? undefined,
        ccaa: p.nom_ccaa ?? undefined,
        provincia: p.nom_prov ?? undefined,
      }
    }
    return { ...feature.value, properties: { ...p, codigo, nombre, ...extraProps } }
  })

  const currentStationThresholds = computed<Record<string, unknown> | undefined>(() => {
    if (!selectedStationCode.value) return undefined
    const station = stations.value.find((s) => s.stationCode === selectedStationCode.value)
    return (station?.threshold ?? null) as Record<string, unknown> | undefined
  })

  // Same hasCaudalNam/hasCaudalMike flags the map and RightContentSaih.vue
  // use to show/hide stations and tabs — a model this station doesn't have
  // never gets a tab here either.
  const selectedStationForAvailability = computed(() =>
    stations.value.find((s) => s.stationCode === selectedStationCode.value)
  )
  const hasCaudalNamAvailable = computed(
    () => selectedStationForAvailability.value?.hasCaudalNam !== false
  )
  const hasCaudalMikeAvailable = computed(
    () => selectedStationForAvailability.value?.hasCaudalMike !== false
  )

  function isEmbalseTabAvailable(tab: string): boolean {
    if (tab.endsWith('NAM')) return hasCaudalNamAvailable.value
    if (tab.endsWith('MIKE')) return hasCaudalMikeAvailable.value
    return true
  }

  // ── Caudal predictions ────────────────────────────────────────────────────

  const isEmbalseForChart = computed(
    () =>
      (
        stations.value.find((s) => s.stationCode === selectedStationCode.value)?.tipoCod ?? ''
      ).toUpperCase() === 'E'
  )

  const codeTypeForChart = computed(
    () =>
      stations.value.find((s) => s.stationCode === selectedStationCode.value)?.tipoCod ?? undefined
  )

  const {
    caudalHistorical,
    caudalForecastHarmonie,
    caudalForecastEpstat,
    caudalForecastEnsP10,
    caudalForecastEnsP25,
    caudalForecastEnsP75,
    caudalForecastEnsP90,
    caudalOutflowHistorical,
    embalseVolumeHistorical,
    mikeForecastHarmonie,
    mikeForecastEpsat,
    mikeChartData,
    mikeVolumeHarmonie,
    mikeVolumeEpsat,
    mikeVolumeEnsP25,
    mikeVolumeEnsP75,
    namVolumeHarmonie,
    namVolumeEpsat,
    namVolumeEnsP10,
    namVolumeEnsP25,
    namVolumeEnsP75,
    namVolumeEnsP90,
    loading: loadingCaudales,
  } = useCaudalPredictions(
    computed(() => selectedStationCode.value ?? ''),
    isEmbalseForChart,
    codeTypeForChart
  )

  // Entrada NAM has the full forecast set (Harmonie + EPS percentiles) —
  // same shape as the aforo "nam" tab's chart data below, minus volumen/
  // resguardo fields, which don't apply to a caudal-only tab.
  const caudalEntradaChartData = computed(() => ({
    historical: caudalHistorical.value,
    forecastHarmonie: caudalForecastHarmonie.value,
    forecastEpsat: caudalForecastEpstat.value,
    forecastEnsP10: caudalForecastEnsP10.value,
    forecastEnsP25: caudalForecastEnsP25.value,
    forecastEnsP90: caudalForecastEnsP90.value,
    forecastEnsP75: caudalForecastEnsP75.value,
  }))

  // No NAM/MIKE forecast exists for caudal de salida — only the observed
  // series — so this one chart data object is shared by both the "Caudal
  // Sal. NAM" and "Caudal Sal. MIKE" tabs.
  const caudalSalidaChartData = computed(() => ({
    historicalOutflow: caudalOutflowHistorical.value,
  }))

  // Kept for the aforo (non-embalse) "NAM" tab below.
  const caudalChartData = computed(() => ({
    historical: caudalHistorical.value,
    forecastHarmonie: caudalForecastHarmonie.value,
    forecastEpsat: caudalForecastEpstat.value,
    forecastEnsP10: caudalForecastEnsP10.value,
    forecastEnsP25: caudalForecastEnsP25.value,
    forecastEnsP90: caudalForecastEnsP90.value,
    forecastEnsP75: caudalForecastEnsP75.value,
  }))

  const { effectiveResguardoPrediction, loadingResguardos } = useResguardos(
    computed(() => selectedStationCode.value ?? ''),
    computed(
      () => isEmbalseForChart.value && !isFileMode.value && selectedSeries.value === 'caudal'
    )
  )

  const volumenOnlyChartData = computed(() => ({
    historicalVolume: embalseVolumeHistorical.value,
    resguardoVolume: effectiveResguardoPrediction.value,
    forecastHarmonie: namVolumeHarmonie.value,
    forecastEpsat: namVolumeEpsat.value,
    forecastEnsP10: namVolumeEnsP10.value,
    forecastEnsP25: namVolumeEnsP25.value,
    forecastEnsP90: namVolumeEnsP90.value,
    forecastEnsP75: namVolumeEnsP75.value,
  }))

  const mikeVolumenChartData = computed(() => ({
    historicalVolume: embalseVolumeHistorical.value,
    resguardoVolume: effectiveResguardoPrediction.value,
    forecastHarmonie: mikeVolumeHarmonie.value,
    forecastEpsat: mikeVolumeEpsat.value,
    forecastEnsP25: mikeVolumeEnsP25.value,
    forecastEnsP75: mikeVolumeEnsP75.value,
  }))

  function handleThresholdFocusComplete(): void {}

  // ── Precipitación Areal ────────────────────────────────────────────────────

  // The sistema, subcuenca and meteoalerta WFS features all expose the
  // ready-made locationId (e.g. "Cuenca.AEMET.17") in the `fews` property.
  const precipArealLocationId = computed<string | null>(() => {
    const fews = (feature.value?.properties as Record<string, unknown> | undefined)?.fews
    return typeof fews === 'string' && fews ? fews : null
  })

  const loadingPrecipAreal = ref(false)
  const precipArealData = ref<DataStationPrediction>({})

  function toForecastDateParam(date: Date): string {
    return date.toISOString().replace(/\.\d{3}Z$/, 'Z')
  }

  // fromForecastDate/toForecastDate filter by forecast *run* issuance date,
  // not by each event's own timestamp. ENS only issues one run a day, so
  // using the exact current time as `from` excludes today's run as soon as
  // it's later than the run's issuance hour, coming back empty (`groups: []`)
  // for the rest of the day. Aligning to the start of the UTC day keeps
  // today's run inside the window, same as the working Swagger request.
  function startOfUtcDay(date: Date): Date {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
  }

  function pickArealSeries(response?: ArealPrecipResponse): ArealPrecipSeries | undefined {
    if (!response) return undefined
    const medGroup = response.groups.find((g) => g.stat === 'Med')
    return (medGroup ?? response.groups[0])?.series[0]
  }

  function arealSeriesToStationPrediction(
    series?: ArealPrecipSeries
  ): StationPrediction | undefined {
    if (!series) return undefined

    const results: PredictionResult[] = series.events.map((e, i) => ({
      id: i,
      date: e.eventDate,
      value: e.value,
      flag: e.flag,
    }))

    return {
      id: series.id,
      stationId: series.locationId,
      stationName: series.stationName,
      predictionTypeName: series.parameterId,
      simulationDate: series.forecastDate,
      predictionDate: series.forecastDate,
      predictionProvider: series.provider,
      predictedBy: series.moduleInstanceId,
      results,
    }
  }

  let precipArealRequestId = 0

  async function loadPrecipArealData(locationId: string): Promise<void> {
    const requestId = ++precipArealRequestId
    loadingPrecipAreal.value = true

    const todayStart = startOfUtcDay(new Date())
    const forecastFrom = toForecastDateParam(todayStart)
    const forecastTo = toForecastDateParam(new Date(todayStart.getTime() + 3 * 24 * 60 * 60 * 1000))
    const observedFrom = toForecastDateParam(
      new Date(todayStart.getTime() - 3 * 24 * 60 * 60 * 1000)
    )
    const observedTo = forecastFrom

    try {
      const [obsRes, harmonieRes, ensRes] = await Promise.all([
        getArealPrecipitationService(locationId, 'obs', observedFrom, observedTo).catch(
          () => undefined
        ),
        getArealPrecipitationService(locationId, 'harmonie', forecastFrom, forecastTo).catch(
          () => undefined
        ),
        getArealPrecipitationService(locationId, 'ens', forecastFrom, forecastTo).catch(
          () => undefined
        ),
      ])

      if (requestId !== precipArealRequestId) return

      precipArealData.value = {
        historical: arealSeriesToStationPrediction(pickArealSeries(obsRes)),
        forecastHarmonie: arealSeriesToStationPrediction(pickArealSeries(harmonieRes)),
        forecastEpsat: arealSeriesToStationPrediction(pickArealSeries(ensRes)),
      }
    } finally {
      if (requestId === precipArealRequestId) loadingPrecipAreal.value = false
    }
  }

  watch(
    [precipArealLocationId, () => localArealFileStore.areas],
    ([locationId]) => {
      if (!locationId) {
        precipArealData.value = {}
        return
      }

      // If this exact area was loaded from a local file, use it directly —
      // no API call at all, mirrors how a local-file station never touches
      // the live predictions endpoints either. Also re-checked whenever the
      // local areal store changes, so loading a file while the panel is
      // already open switches over without needing to reopen it. Matched
      // case/whitespace-insensitively in case the WFS `fews` value and the
      // file's locationId differ only in casing or stray spaces.
      const normalizedId = locationId.trim().toUpperCase()
      const localArea = localArealFileStore.areas.find(
        (a) => a.id.trim().toUpperCase() === normalizedId
      )

      if (localArea) {
        precipArealRequestId += 1
        loadingPrecipAreal.value = false
        precipArealData.value = localArea.predictions
        return
      }

      void loadPrecipArealData(locationId)
    },
    { immediate: true }
  )

  // ── Watchers ──────────────────────────────────────────────────────────────

  watch(selectedEmbalseChartTab, (tab) => mountedTabs.add(tab))
  watch(selectedCaudalTypeChartTab, (tab) => mountedTabs.add(tab))

  watch(selectedStationCode, () => {
    selectedEmbalseChartTab.value = 'caudalEntradaNAM'
    selectedCaudalTypeChartTab.value = 'nam'
    mountedTabs.clear()
    mountedTabs.add('caudalEntradaNAM')
    mountedTabs.add('nam')
  })

  // Corrects the selected tab whenever it points at an unavailable model —
  // runs right after the reset above (registration order), so a station
  // with no NAM (or no MIKE) data lands on whichever model it does have
  // instead of the plain default.
  watch(
    [hasCaudalNamAvailable, hasCaudalMikeAvailable, selectedStationCode],
    () => {
      if (!isEmbalseTabAvailable(selectedEmbalseChartTab.value)) {
        selectedEmbalseChartTab.value = hasCaudalNamAvailable.value
          ? 'caudalEntradaNAM'
          : hasCaudalMikeAvailable.value
            ? 'caudalEntradaMIKE'
            : 'caudalEntradaNAM'
      }

      if (selectedCaudalTypeChartTab.value === 'nam' && !hasCaudalNamAvailable.value) {
        selectedCaudalTypeChartTab.value = hasCaudalMikeAvailable.value ? 'mike' : 'nam'
      } else if (selectedCaudalTypeChartTab.value === 'mike' && !hasCaudalMikeAvailable.value) {
        selectedCaudalTypeChartTab.value = hasCaudalNamAvailable.value ? 'nam' : 'mike'
      } else if (
        selectedCaudalTypeChartTab.value === 'combined' &&
        (!hasCaudalNamAvailable.value || !hasCaudalMikeAvailable.value)
      ) {
        selectedCaudalTypeChartTab.value = hasCaudalNamAvailable.value ? 'nam' : 'mike'
      }
    },
    { immediate: true }
  )

  watch(
    selectedRouteValue,
    (code) => {
      selectedStationCode.value = null
      selectedChartData.value = null
      if (code) {
        void loadFeature(code)
      } else {
        feature.value = null
        stations.value = []
        loadingStations.value = false
      }
    },
    { immediate: true }
  )

  // Loading/removing a local file while this panel is already open should
  // switch its station source immediately, not just on the next area click.
  watch([isFileMode, () => localFileStore.stationsWithPredictions], () => {
    if (feature.value) void loadStations(feature.value)
  })

  // ── Data loading ──────────────────────────────────────────────────────────

  function stationsSearchParams(
    feat: GeoJSON.Feature | null
  ): Parameters<typeof getStationsByAreaService>[0] | null {
    const p = (feat?.properties ?? {}) as Record<string, unknown>
    if (props.kind === 'subcuenca') {
      const name = String(p.cuencasname ?? p.cuencasName ?? p.name ?? p.nombre ?? '').trim()
      return name ? { subBasinName: name } : null
    }
    if (props.kind === 'sistema') {
      const name = String(p.sistema ?? p.systemName ?? p.name ?? p.nombre ?? '').trim()
      return name ? { sistemaName: name } : null
    }
    if (props.kind === 'zona') {
      const id = p.ogc_fid != null ? String(p.ogc_fid).trim() : ''
      return id ? { zonaExplOgcFid: id } : null
    }
    const id = p.cod_z != null ? String(p.cod_z).trim() : ''
    return id ? { meteoalertaZonaCode: id } : null
  }

  async function loadStations(feat: GeoJSON.Feature | null): Promise<void> {
    const requestId = ++stationsRequestId

    // Reading-from-file mode never hits the live stations API — instead
    // filter the file's stations down to whichever fall inside this area's
    // own polygon (the file has no area membership of its own to key off).
    if (isFileMode.value) {
      stations.value = filterStationsInsideFeature(localFileStore.stationsWithPredictions, feat)
      loadingStations.value = false
      return
    }

    const params = stationsSearchParams(feat)

    if (!params) {
      stations.value = []
      loadingStations.value = false
      return
    }

    loadingStations.value = true
    try {
      const items = await getStationsByAreaService(params)
      if (requestId !== stationsRequestId) return
      stations.value = items
    } catch {
      if (requestId !== stationsRequestId) return
      stations.value = []
    } finally {
      if (requestId === stationsRequestId) loadingStations.value = false
    }
  }

  async function loadFeature(code: string): Promise<void> {
    if (!layerConfig.value) return
    feature.value = null
    stations.value = []
    loadingFeature.value = true
    try {
      feature.value = await getWFSFeatureById(layerConfig.value, wfsFieldName.value, code)
      console.log('[feature properties]', feature.value?.properties)
      await loadStations(feature.value)
    } catch {
      // feature.value and stations.value already reset above
    } finally {
      loadingFeature.value = false
    }
  }

  async function fetchChartData(stationCode: string): Promise<void> {
    const requestId = ++chartFetchId
    loadingChart.value = true
    selectedChartData.value = null

    const historicalType: PredictionTypeName = 'WI__01.historical'
    const harmonieType: PredictionTypeName = 'P.harmonie.forecast'
    const epsType: PredictionTypeName = 'P.ens.forecast'

    function latestDate(
      resp: Awaited<ReturnType<typeof getAvailablePredictionsService>>
    ): string | undefined {
      return [...(resp.simulationDates ?? []).map((d) => d.simulationDate), ...(resp.dates ?? [])]
        .filter((v): v is string => Boolean(v))
        .sort((a, b) => b.localeCompare(a))[0]
    }

    const now = new Date()
    const historicalEndDate = now.toISOString()
    const historicalStartDate = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000).toISOString()

    try {
      const [harmonieDates, epsDates] = await Promise.all([
        getAvailablePredictionsService(stationCode, harmonieType),
        getAvailablePredictionsService(stationCode, epsType),
      ])

      if (requestId !== chartFetchId) return

      const harmonieDateStr = latestDate(harmonieDates)
      const epsDateStr = latestDate(epsDates)

      const [harmoniePred, epsPred, historicalPred, p10Pred, p25Pred, p75Pred, p90Pred] =
        await Promise.all([
          harmonieDateStr
            ? getPredictionsService(stationCode, harmonieType, harmonieDateStr)
            : Promise.resolve(undefined),
          epsDateStr
            ? getPredictionsService(stationCode, epsType, epsDateStr)
            : Promise.resolve(undefined),
          getHistoricalPredictionService(
            stationCode,
            historicalType,
            historicalStartDate,
            historicalEndDate
          ),
          epsDateStr
            ? getPredictionsService(stationCode, epsType, epsDateStr, '10')
            : Promise.resolve(undefined),
          epsDateStr
            ? getPredictionsService(stationCode, epsType, epsDateStr, '25')
            : Promise.resolve(undefined),
          epsDateStr
            ? getPredictionsService(stationCode, epsType, epsDateStr, '75')
            : Promise.resolve(undefined),
          epsDateStr
            ? getPredictionsService(stationCode, epsType, epsDateStr, '90')
            : Promise.resolve(undefined),
        ])

      if (requestId !== chartFetchId) return

      selectedChartData.value = {
        historical: historicalPred,
        forecastHarmonie: harmoniePred,
        forecastEpsat: epsPred,
        forecastEnsP10: p10Pred,
        forecastEnsP25: p25Pred,
        forecastEnsP75: p75Pred,
        forecastEnsP90: p90Pred,
      }
    } catch {
      if (requestId === chartFetchId) selectedChartData.value = null
    } finally {
      if (requestId === chartFetchId) loadingChart.value = false
    }
  }

  // ── Bus & lifecycle ───────────────────────────────────────────────────────

  const stopBusListener = selectionBus.on((payload) => {
    selectedSeries.value = payload.series
    selectedStationName.value = payload.station?.nombre ?? ''

    if (!payload.station) {
      selectedChartData.value = null
      loadingChart.value = false
      return
    }

    if (payload.series === 'precipitacion') {
      void fetchChartData(payload.station.codigo)
    }
  })

  function closeDrawer() {
    if (!selectedRouteValue.value) return
    const query = { ...route.query }
    delete query[routeKey.value]
    router.replace({ query })
  }

  onBeforeUnmount(() => {
    stopBusListener()
  })
</script>

<style scoped>
  .chart-tab-root {
    position: relative;
  }

  .chart-tab-overlay {
    position: absolute;
    inset: 0;
  }

  .chart-tab-panel--hidden {
    visibility: hidden;
    pointer-events: none;
  }
</style>
