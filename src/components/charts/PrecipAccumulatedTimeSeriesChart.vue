<template>
  <div class="precip-accum-ts-chart">
    <div v-if="loading" :style="{ height: `${chartHeight}px` }">
      <v-skeleton-loader type="image" class="h-100 w-100" />
    </div>

    <apexchart
      v-else-if="hasData"
      type="line"
      :height="chartHeight"
      :options="chartOptions"
      :series="series"
    />

    <div
      v-else
      class="d-flex align-center justify-center text-caption text-medium-emphasis"
      :style="{ height: `${chartHeight}px` }"
    >
      Sin datos para mostrar
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'

  import type { ApexOptions } from 'apexcharts'

  import type { StationPrediction } from '@/types/Predictions'

  const props = withDefaults(
    defineProps<{
      precipitationsHistorical?: StationPrediction

      precipitationsForecastHarmonie?: StationPrediction

      precipitationsForecastEpstat?: StationPrediction

      loading?: boolean

      height?: number
    }>(),

    {
      precipitationsHistorical: undefined,

      precipitationsForecastHarmonie: undefined,

      precipitationsForecastEpstat: undefined,

      loading: false,

      height: 400,
    }
  )

  const EPS_MAX_FORECAST_DAYS = 6
  const HOUR_MS = 60 * 60 * 1000

  const chartHeight = computed(() => props.height)

  type TsPoint = { x: number; y: number | null }
  type RainPoint = TsPoint & { intervalStart: number }
  type ChartSeries = { name: string; type: 'bar' | 'area'; data: TsPoint[] }

  function toRainPoints(
    prediction: StationPrediction | undefined,
    variableStep = false
  ): RainPoint[] {
    if (!prediction?.results?.length) return []

    const points = prediction.results
      .map((r) => {
        const ts = new Date(r.date).getTime()
        if (!Number.isFinite(ts)) return null

        const v = r.value == null ? NaN : Number(r.value)
        return { x: ts, y: Number.isFinite(v) ? v : null }
      })
      .filter((p): p is TsPoint => p !== null)
      .sort((a, b) => a.x - b.x)

    return points.map((point, index) => {
      const previousTime = points[index - 1]?.x
      const nextTime = points[index + 1]?.x ?? point.x + HOUR_MS
      const intervalStart = variableStep
        ? (previousTime ?? point.x - (nextTime - point.x))
        : Math.max(point.x - HOUR_MS, previousTime ?? -Infinity)
      return { ...point, intervalStart }
    })
  }

  function accumulateByDay(points: RainPoint[], forecastStart: number | null = null): TsPoint[] {
    if (!points.some((point) => point.y !== null)) return []

    const accumulated: TsPoint[] = []
    let activeDayEnd: number | undefined
    let total = 0

    for (const { x, y, intervalStart } of points) {
      const intervalDuration = x - intervalStart
      let segmentStart = Math.max(intervalStart, forecastStart ?? intervalStart)

      // Each value describes the interval ending at x. Prorate steps that cross midnight.
      while (segmentStart < x) {
        const dayStart = new Date(segmentStart).setHours(0, 0, 0, 0)
        const dayEnd = new Date(segmentStart).setHours(24, 0, 0, 0)
        const segmentEnd = Math.min(x, dayEnd)

        if (dayEnd !== activeDayEnd) {
          if (activeDayEnd !== undefined && activeDayEnd < dayStart) {
            // Close the previous day and leave a gap across days with no readings.
            accumulated.push({ x: activeDayEnd, y: 0 }, { x: activeDayEnd, y: null })
          }
          // Both the previous total and the reset can land at midnight.
          const resetTime = activeDayEnd === undefined ? segmentStart : dayStart
          accumulated.push({ x: resetTime, y: y === null ? null : 0 })
          activeDayEnd = dayEnd
          total = 0
        }

        if (y !== null) total += y * ((segmentEnd - segmentStart) / intervalDuration)
        accumulated.push({ x: segmentEnd, y: y === null ? null : total })
        segmentStart = segmentEnd
      }
    }

    return accumulated
  }

  const observedPoints = computed(() => toRainPoints(props.precipitationsHistorical))

  const observedEndTs = computed((): number | null => {
    const pts = observedPoints.value.filter((p) => p.y !== null)

    if (!pts.length) return null

    return pts[pts.length - 1].x
  })

  const harmoniePoints = computed(() => {
    const endTs = observedEndTs.value
    return toRainPoints(props.precipitationsForecastHarmonie).filter(
      (p) => endTs === null || p.x > endTs
    )
  })

  const epsPoints = computed(() => {
    const endTs = observedEndTs.value
    const cutoff = endTs === null ? null : endTs + EPS_MAX_FORECAST_DAYS * 24 * HOUR_MS
    return toRainPoints(props.precipitationsForecastEpstat, true).filter(
      (p) => (endTs === null || p.x > endTs) && (cutoff === null || p.x <= cutoff)
    )
  })

  const series = computed((): ChartSeries[] => {
    const result: ChartSeries[] = []

    if (observedPoints.value.length) {
      result.push({ name: 'Observado (horario)', type: 'bar', data: observedPoints.value })

      const daily = accumulateByDay(observedPoints.value)

      if (daily.length) {
        result.push({ name: 'Observado (diario)', type: 'area', data: daily })
      }
    }

    if (harmoniePoints.value.length) {
      result.push({ name: 'Harmonie (horario)', type: 'bar', data: harmoniePoints.value })

      const daily = accumulateByDay(harmoniePoints.value, observedEndTs.value)

      if (daily.length) {
        result.push({ name: 'Harmonie (diario)', type: 'area', data: daily })
      }
    }

    if (epsPoints.value.length) {
      result.push({ name: 'EPS Medio (horario)', type: 'bar', data: epsPoints.value })

      const daily = accumulateByDay(epsPoints.value, observedEndTs.value)

      if (daily.length) {
        result.push({ name: 'EPS Medio (diario)', type: 'area', data: daily })
      }
    }

    return result
  })

  const hasData = computed(() => series.value.some((s) => s.data.length > 0))

  const SERIES_COLORS: Record<string, string> = {
    'Observado (horario)': '#2E7D32',

    'Observado (diario)': '#81C784',

    'Harmonie (horario)': '#1565C0',

    'Harmonie (diario)': '#64B5F6',

    'EPS Medio (horario)': '#E65100',

    'EPS Medio (diario)': '#FFB74D',
  }

  const dynamicColors = computed(() => series.value.map((s) => SERIES_COLORS[s.name] ?? '#9E9E9E'))

  const dynamicFillOpacity = computed(() =>
    series.value.map((s) => (s.type === 'area' ? 0.3 : 0.9))
  )

  const dynamicStrokeWidth = computed(() => series.value.map((s) => (s.type === 'bar' ? 0 : 2)))

  const observedEndAnnotation = computed(() => {
    const ts = observedEndTs.value

    if (!ts) return []

    return [
      {
        x: ts,
        borderColor: '#455A64',
        strokeDashArray: 4,
        label: {
          text: 'Tº',
          orientation: 'horizontal',
          style: { background: '#455A64', color: '#fff', fontSize: '10px' },
        },
      },
    ]
  })

  const chartOptions = computed<ApexOptions>(() => ({
    chart: {
      type: 'line',
      stacked: false,
      zoom: { enabled: true, type: 'x', autoScaleYaxis: false, allowMouseWheelZoom: false },
      toolbar: {
        show: true,
        tools: { download: true, zoom: true, zoomin: true, zoomout: true, pan: true, reset: true },
      },
    },

    colors: dynamicColors.value,

    fill: { opacity: dynamicFillOpacity.value },

    stroke: {
      width: dynamicStrokeWidth.value,

      curve: 'stepline',
    },

    dataLabels: { enabled: false },

    plotOptions: {
      bar: { columnWidth: '80%' },
    },

    xaxis: {
      type: 'datetime',

      labels: {
        datetimeUTC: false,

        datetimeFormatter: {
          year: 'yyyy',

          month: "MMM 'yy",

          day: 'dd/MM',

          hour: 'dd/MM HH:mm',
        },
      },
    },

    yaxis: [
      {
        min: 0,

        seriesName: series.value.filter((s) => s.type === 'bar').map((s) => s.name),
        title: { text: 'mm/hora' },

        labels: { formatter: (v: number) => Number(v).toFixed(1) },
      },

      {
        opposite: true,

        min: 0,

        seriesName: series.value.filter((s) => s.type === 'area').map((s) => s.name),
        show: series.value.some((s) => s.type === 'area'),
        title: { text: 'mm/día' },

        labels: { formatter: (v: number) => Number(v).toFixed(1) },
      },
    ],

    tooltip: {
      shared: true,

      intersect: false,

      followCursor: true,

      x: { format: 'dd/MM HH:mm' },
    },

    annotations: {
      xaxis: observedEndAnnotation.value,
    },

    legend: {
      position: 'bottom',

      horizontalAlign: 'center',
    },
  }))
</script>

<style scoped>
  .precip-accum-ts-chart .apexcharts-tooltip {
    pointer-events: none !important;
  }
</style>
