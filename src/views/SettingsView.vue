<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useTheme } from '@/composables/useTheme'
import { useFitnessStore } from '@/stores/fitness'
import { validateData, localDate, type FitnessData } from '@/domain/fitness'
import { createId } from '@/utils/id'
import FixedModal from '@/components/common/FixedModal.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import ActionMenu from '@/components/common/ActionMenu.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import HeaderButton from '@/components/common/HeaderButton.vue'
const store = useFitnessStore()
const { isDarkMode, toggleDarkMode } = useTheme()
const query = ref('')
const edit = ref<{
  id?: string
  name: string
  categoryId: string
}>()
const deletion = ref<{ id: string; name: string }>()
const error = ref('')
const imported = ref<FitnessData>()
watch(
  () => store.ownerId,
  () => {
    edit.value = undefined
    deletion.value = undefined
    imported.value = undefined
    error.value = ''
  },
)
const visible = computed(() =>
  [
    ...store.fixedCategories,
    ...store.data.categories
      .filter(
        (c) =>
          !store.fixedCategories.some((fixed) => fixed.id === c.id) &&
          store.data.exercises.some((e) => e.categoryId === c.id),
      )
      .map((c) => ({ ...c, name: `待分類（${c.name}）` })),
  ]
    .map((c) => ({
      ...c,
      exercises: store.data.exercises.filter(
        (e) =>
          e.categoryId === c.id &&
          (!query.value || e.name.includes(query.value) || c.name.includes(query.value)),
      ),
    }))
    .filter((c) => !query.value || c.name.includes(query.value) || c.exercises.length),
)
function open(id?: string, categoryId = '') {
  error.value = ''
  const item = store.data.exercises.find((e) => e.id === id)
  const currentCategory = item?.categoryId ?? categoryId
  edit.value = {
    id,
    name: item?.name ?? '',
    categoryId: store.fixedCategories.some((c) => c.id === currentCategory)
      ? currentCategory
      : store.fixedCategories[0]!.id,
  }
}
function save() {
  const form = edit.value
  if (!form) return
  const name = form.name.trim()
  if (!name) {
    error.value = '請輸入名稱'
    return
  }
  if (!store.fixedCategories.some((c) => c.id === form.categoryId)) {
    error.value = '請選擇分類'
    return
  }
  if (
    store.mutate((d) => {
      const exercise = d.exercises.find((e) => e.id === form.id)
      if (exercise) {
        exercise.name = name
        exercise.categoryId = form.categoryId
      } else d.exercises.push({ id: createId(), name, categoryId: form.categoryId })
    })
  ) {
    edit.value = undefined
    store.message = '已儲存'
  } else error.value = store.error
}
function remove() {
  const item = deletion.value
  if (!item) return
  if (
    store.mutate((d) => {
      d.exercises = d.exercises.filter((e) => e.id !== item.id)
    })
  ) {
    deletion.value = undefined
    store.message = '已刪除'
  }
}
function exportData() {
  const url = URL.createObjectURL(
    new Blob([store.unreadableBackup ?? JSON.stringify(store.data, null, 2)], {
      type: 'application/json',
    }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = `fitness-${localDate()}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
async function readBackup(event: Event) {
  error.value = ''
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    if (file.size > 10 * 1024 * 1024) throw new Error('備份檔案過大')
    imported.value = validateData(JSON.parse(await file.text()))
  } catch (e) {
    error.value = e instanceof Error ? e.message : '無法讀取備份'
  } finally {
    input.value = ''
  }
}
function importData() {
  if (imported.value && store.commit(imported.value, true)) {
    imported.value = undefined
    store.message = '已匯入'
  }
}
</script>
<template>
  <div class="stack settings-page">
    <PageHeader title="設定">
      <template #actions>
        <HeaderButton @click="toggleDarkMode">
          {{ isDarkMode ? '淺色模式' : '深色模式' }}
        </HeaderButton>
      </template>
    </PageHeader>
    <section class="stack" aria-label="分類與動作管理">
      <h2>分類與動作</h2>
      <label class="sr-only" for="exercise-search">搜尋動作或分類</label
      ><input id="exercise-search" v-model="query" type="search" placeholder="搜尋動作或分類" />
      <p v-if="error" role="alert" class="error">{{ error }}</p>
      <div v-for="c in visible" :key="c.id" class="card category-card">
        <div class="row between">
          <h3 class="row">
            <i class="color-dot" :style="{ background: c.color }"></i>{{ c.name
            }}<span class="muted">{{
              store.data.exercises.filter((e) => e.categoryId === c.id).length
            }}</span>
          </h3>
        </div>
        <div v-for="e in c.exercises" :key="e.id" class="exercise-row row between">
          <span>{{ e.name }}</span
          ><ActionMenu
            :label="`${e.name}動作選單`"
            :items="[
              { label: '編輯', action: () => open(e.id) },
              {
                label: '刪除',
                action: () => (deletion = { id: e.id, name: e.name }),
                danger: true,
              },
            ]"
          />
        </div>
        <button
          v-if="store.fixedCategories.some((fixed) => fixed.id === c.id)"
          type="button"
          class="add-exercise"
          :aria-label="`在${c.name}新增動作`"
          @click="open(undefined, c.id)"
        >
          ＋ 新增動作
        </button>
      </div>
      <p v-if="!visible.length" class="empty">沒有符合的項目</p>
    </section>
    <section class="card stack">
      <h2>資料備份</h2>
      <p class="muted">{{ store.ownerId ? '帳戶資料已在此裝置備份' : '資料儲存在此瀏覽器' }}</p>
      <div class="two-fields">
        <button type="button" class="ui-button ui-button--secondary" @click="exportData">
          匯出</button
        ><label class="ui-button ui-button--secondary import-button"
          >匯入<input
            type="file"
            accept="application/json,.json"
            aria-label="匯入備份"
            @change="readBackup"
        /></label>
      </div>
    </section>
    <FixedModal
      v-if="edit"
      panel-tag="form"
      :label="`${edit.id ? '編輯' : '新增'}動作`"
      @close="edit = undefined"
      @submit="save"
      ><template #header
        ><h2>{{ edit.id ? '編輯' : '新增' }}動作</h2>
        <button type="button" class="icon-button" aria-label="關閉" @click="edit = undefined">
          ×
        </button></template
      ><template #body
        ><label class="field">名稱<input v-model="edit.name" required maxlength="80" /></label
        ><label class="field"
          >分類<select v-model="edit.categoryId" aria-label="分類" required>
            <option v-for="c in store.fixedCategories" :key="c.id" :value="c.id">
              {{ c.name }}
            </option>
          </select></label
        >
        <p v-if="error" role="alert" class="error">{{ error }}</p></template
      ><template #footer
        ><button type="submit" class="ui-button ui-button--primary">儲存</button></template
      ></FixedModal
    >
    <ConfirmDialog
      v-if="deletion"
      title="刪除動作"
      :message="deletion.name"
      confirm-label="刪除"
      tone="danger"
      @cancel="deletion = undefined"
      @confirm="remove"
    />
    <ConfirmDialog
      v-if="imported"
      title="匯入備份"
      message="取代目前資料？"
      confirm-label="匯入"
      @cancel="imported = undefined"
      @confirm="importData"
    />
  </div>
</template>
<style scoped>
.settings-page {
  gap: 16px;
}
.category-card {
  padding: 10px 14px;
}
.color-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.exercise-row {
  border-top: 1px solid var(--color-divider);
  font-size: 0.85rem;
  padding-left: 18px;
  overflow-wrap: anywhere;
}
.add-exercise {
  border: 0;
  background: transparent;
  color: var(--color-primary);
  font: inherit;
  font-size: 0.8rem;
  padding: 12px 18px;
}
.import-button {
  position: relative;
  display: grid;
  place-items: center;
  overflow: hidden;
}
.import-button input {
  position: absolute;
  inset: 0;
  opacity: 0;
  width: 100%;
  height: 100%;
  cursor: pointer;
}
</style>
