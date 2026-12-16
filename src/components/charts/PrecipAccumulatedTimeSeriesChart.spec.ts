import { mount } from '@vue/test-utils'
import { defineComponent, type PropType } from 'vue'
import { describe, expect, it } from 'vitest'

import type { ApexOptions } from 'apexcharts'
import type { StationPrediction } from '@/types/Predictions'
import PrecipAccumulatedTimeSeriesChart from './PrecipAccumulatedTimeSeriesChart.vue'

const ApexChartStub = defineComponent({
  props: {
    series: { type: Array, required: true },
    options: { type: Object as PropType<ApexOptions>, required: true },
  },
  render: () => null,
})

const chartComponents = {
  components: { apexchart: ApexChartStub },
  stubs: { 'v-skeleton-loader': true },
}

function prediction(readings: [string, number][]): StationPrediction {
  return {
    id: 'precipitation',
    stationId: 'station',
    stationName: 'Station',
    predictionTypeName: 'precipitation',
    simulationDate: '',
    predictionDate: '',
    predictionProvider: '',
    predictedBy: '',
    results: readings.map(([date, value], id) => ({ id, date, value, flag: 0 })),
  }
}

function point(date: string, y: number) {
  return { x: new Date(date).getTime(), y }
}

describe('PrecipAccumulatedTimeSeriesChart', () => {
  it('adds rain at the supplied hour and holds the total through dry hours', () => {
    const wrapper = mount(PrecipAccumulatedTimeSeriesChart, {
      props: {
        precipitationsForecastHarmonie: prediction([
          ['2026-12-16T21:00:00', 0],
          ['2026-12-16T23:00:00', 2],
          ['2026-12-16T22:00:00', 1],
          ['2026-12-17T00:00:00', 0],
        ]),
      },
      global: chartComponents,
    })

    const chart = wrapper.getComponent(ApexChartStub)
    expect(chart.props('series')).toContainEqual({
      name: 'Harmonie (diario)',
      type: 'area',
      data: [
        point('2026-12-16T20:00:00', 0),
        point('2026-12-16T21:00:00', 0),
        point('2026-12-16T22:00:00', 1),
        point('2026-12-16T23:00:00', 3),
        point('2026-12-17T00:00:00', 3),
      ],
    })
    expect(chart.props('options').stroke?.curve).toBe('stepline')
  })

  it('includes the reading ending at midnight in the closing total before resetting', () => {
    const wrapper = mount(PrecipAccumulatedTimeSeriesChart, {
      props: {
        precipitationsHistorical: prediction([
          ['2026-12-16T23:00:00', 1],
          ['2026-12-17T00:00:00', 2],
          ['2026-12-17T01:00:00', 4],
        ]),
      },
      global: chartComponents,
    })

    expect(wrapper.getComponent(ApexChartStub).props('series')).toContainEqual({
      name: 'Observado (diario)',
      type: 'area',
      data: [
        point('2026-12-16T22:00:00', 0),
        point('2026-12-16T23:00:00', 1),
        point('2026-12-17T00:00:00', 3),
        point('2026-12-17T00:00:00', 0),
        point('2026-12-17T01:00:00', 4),
      ],
    })
  })

  it('splits an EPS interval at midnight and clips the part covered by observations', () => {
    const wrapper = mount(PrecipAccumulatedTimeSeriesChart, {
      props: {
        precipitationsHistorical: prediction([['2026-12-16T22:30:00', 1]]),
        precipitationsForecastEpstat: prediction([
          ['2026-12-16T22:00:00', 0],
          ['2026-12-17T01:00:00', 6],
          ['2026-12-17T04:00:00', 0],
        ]),
      },
      global: chartComponents,
    })

    const chart = wrapper.getComponent(ApexChartStub)
    expect(chart.props('series')).toContainEqual({
      name: 'EPS Medio (diario)',
      type: 'area',
      data: [
        point('2026-12-16T22:30:00', 0),
        point('2026-12-17T00:00:00', 3),
        point('2026-12-17T00:00:00', 0),
        point('2026-12-17T01:00:00', 2),
        point('2026-12-17T04:00:00', 2),
      ],
    })
    expect(chart.props('options').yaxis).toEqual([
      expect.objectContaining({ seriesName: ['Observado (horario)', 'EPS Medio (horario)'] }),
      expect.objectContaining({ seriesName: ['Observado (diario)', 'EPS Medio (diario)'] }),
    ])
  })
})
