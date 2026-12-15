import { mount } from '@vue/test-utils'
import { defineComponent, type PropType } from 'vue'
import { describe, expect, it } from 'vitest'

import type { ApexOptions } from 'apexcharts'
import type { SeriesItem, StationPrediction } from '@/types/Predictions'
import ForecastChartNew from './ForecastChartNew.vue'

const ApexChartStub = defineComponent({
  props: {
    series: { type: Array as PropType<SeriesItem[]>, required: true },
    options: { type: Object as PropType<ApexOptions>, required: true },
  },
  render: () => null,
})

function prediction(readings: [string, number][]): StationPrediction {
  return {
    id: 'volume',
    stationId: 'E_25',
    stationName: 'Cazalegas',
    predictionTypeName: 'volume',
    simulationDate: '',
    predictionDate: '',
    predictionProvider: '',
    predictedBy: '',
    results: readings.map(([date, value], id) => ({ id, date, value, flag: 0 })),
  }
}

function renderVolumeChart(data: InstanceType<typeof ForecastChartNew>['$props']['data']) {
  return mount(ForecastChartNew, {
    props: { data, isEmbalse: true, volumeOnly: true },
    global: {
      components: { apexchart: ApexChartStub },
      stubs: { 'v-skeleton-loader': true },
    },
  }).getComponent(ApexChartStub)
}

describe('reservoir volume and reserve', () => {
  it('plots the observed and predicted volumes with the reserve on one axis', () => {
    const chart = renderVolumeChart({
      historicalVolume: prediction([['2026-07-13T12:00:00', 6.2]]),
      forecastHarmonie: prediction([
        ['2026-07-14T12:00:00', 8],
        ['2026-07-15T12:00:00', 8.5],
        ['2026-07-16T12:00:00', 9],
        ['2026-07-17T12:00:00', 9.5],
      ]),
      resguardoVolume: prediction([
        ['2026-07-14T00:00:00', 7],
        ['2026-07-14T23:59:59.999', 7],
        ['2026-07-16T00:00:00', 7.5],
        ['2026-07-16T23:59:59.999', 7.5],
      ]),
    })

    const series = chart.props('series')
    const index = series.findIndex((entry) => entry.name === 'Resguardo')
    expect(series.map((entry) => entry.name)).toEqual([
      'Volumen observado',
      'Resguardo',
      'Volumen Predicción Det. Harmonie',
    ])
    expect(series.map((entry) => entry.yAxisIndex)).toEqual([0, 0, 0])
    expect(series[index].data).toEqual([
      expect.objectContaining({ y: null }),
      expect.objectContaining({ y: 7 }),
      expect.objectContaining({ y: null }),
      expect.objectContaining({ y: 7.5 }),
      expect.objectContaining({ y: null }),
    ])
    expect(chart.props('options').yaxis).toMatchObject({ title: { text: 'hm3' } })
    expect(chart.props('options').stroke?.curve).toEqual(['smooth', 'stepline', 'smooth'])
  })

  it('indicates that no reserve is available when the volume dates fall outside its validity', () => {
    const chart = renderVolumeChart({
      historicalVolume: prediction([['2026-12-14T12:00:00', 6.2]]),
      resguardoVolume: prediction([
        ['2026-09-30T00:00:00', 7],
        ['2026-09-30T23:59:59.999', 7],
      ]),
    })

    expect(chart.props('series').map((entry) => entry.name)).toEqual(['Volumen observado'])
    expect(chart.props('options').subtitle?.text).toBe(
      'Resguardo no disponible para las fechas del gráfico'
    )
  })
})
