import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { useFitnessStore } from './fitness'

export const useWorkoutOrderStore = defineStore('workoutOrder', () => {
  const fitness = useFitnessStore()
  const editing = ref(false)
  const dragging = ref(false)
  const ids = ref<string[]>([])
  let originalIds = ''
  const workouts = computed(() => {
    if (!editing.value) return fitness.dayWorkouts
    const byId = new Map(fitness.dayWorkouts.map((workout) => [workout.id, workout]))
    return ids.value.flatMap((id) => {
      const workout = byId.get(id)
      return workout ? [workout] : []
    })
  })
  function cancel() {
    editing.value = false
    dragging.value = false
    ids.value = []
  }
  function start() {
    if (!fitness.canWrite || fitness.dayWorkouts.length < 2) return
    ids.value = fitness.dayWorkouts.map((workout) => workout.id)
    originalIds = JSON.stringify(ids.value)
    editing.value = true
  }
  function move(from: number, to: number) {
    if (
      !editing.value ||
      from === to ||
      from < 0 ||
      to < 0 ||
      from >= ids.value.length ||
      to >= ids.value.length
    )
      return
    const next = [...ids.value]
    next.splice(to, 0, next.splice(from, 1)[0]!)
    ids.value = next
  }
  function save() {
    if (!editing.value || dragging.value) return
    if (JSON.stringify(fitness.dayWorkouts.map((workout) => workout.id)) !== originalIds) {
      cancel()
      fitness.message = '紀錄已更新，請重新排序'
      return
    }
    if (JSON.stringify(ids.value) === originalIds) {
      cancel()
      return
    }
    const ordered = [...workouts.value]
    if (
      fitness.mutate((data) => {
        let index = 0
        data.workouts = data.workouts.map((workout) =>
          workout.date === fitness.selectedDate ? { ...ordered[index++]! } : workout,
        )
      })
    ) {
      cancel()
      fitness.message = '已儲存'
    }
  }
  watch([() => fitness.ownerId, () => fitness.selectedDate], cancel, { flush: 'sync' })
  watch(
    () => fitness.dayWorkouts.map((workout) => workout.id).join(','),
    () => {
      if (editing.value) cancel()
    },
    { flush: 'sync' },
  )
  return { editing, dragging, workouts, start, cancel, move, save }
})
