<script setup lang="ts">
import {
    VueBadge,
    VueButton,
    VueCard,
    VueCheckbox,
    VueCodeBlock,
    VueDialog,
    VueDrawer,
    VueDropdown,
    VueDropdownButton,
    VueFormField,
    VueIcIcon,
    VueIcon,
    VueInput,
    VueLoadingIndicator,
    VueSelect,
    VueSwitch,
    VueTooltip
} from '@vue/devtools-ui';
import { ref } from 'vue';

const state = new URLSearchParams(location.search).get('state') ?? 'static';
const variants = [
    'default',
    'primary',
    'accent',
    'danger',
    'warning',
    'info',
    'success'
] as const;
const on = ref(true);
const off = ref(false);
const text = ref('hello');
const empty = ref('');
const selected = ref('a');
const options = [
    { label: 'Alpha', value: 'a' },
    { label: 'Beta', value: 'b' }
];
const row =
    'display:flex;gap:8px;align-items:center;margin:6px 0;flex-wrap:wrap';
const title = 'font:12px monospace;opacity:.6;margin:14px 0 2px';
</script>

<template>
    <div style="padding: 16px; width: 960px" class="$ui-text $ui-bg-base">
        <template v-if="state === 'static'">
            <div :style="title">Badge / Card / LoadingIndicator</div>
            <div :style="row">
                <VueBadge>badge</VueBadge>
                <VueCard style="padding: 8px 12px">card</VueCard>
                <VueLoadingIndicator />
            </div>
            <div :style="title">Button normal</div>
            <div :style="row">
                <VueButton v-for="v in variants" :key="v" :type="v">{{
                    v
                }}</VueButton>
            </div>
            <div :style="title">Button flat</div>
            <div :style="row">
                <VueButton v-for="v in variants" :key="v" :type="v" flat>{{
                    v
                }}</VueButton>
            </div>
            <div :style="title">Button outlined</div>
            <div :style="row">
                <VueButton v-for="v in variants" :key="v" :type="v" outlined>{{
                    v
                }}</VueButton>
            </div>
            <div :style="title">Button mini / full / loading / disabled</div>
            <div :style="row">
                <VueButton size="mini">mini</VueButton>
                <VueButton round="full" type="primary">full</VueButton>
                <VueButton loading>loading</VueButton>
                <VueButton disabled>disabled</VueButton>
            </div>
            <div :style="title">Checkbox / Switch</div>
            <div :style="row">
                <VueCheckbox v-model="on" />
                <VueCheckbox v-model="off" />
                <VueCheckbox v-model="on" variant="accent" />
                <VueSwitch v-model="on">on</VueSwitch>
                <VueSwitch v-model="off">off</VueSwitch>
                <VueSwitch v-model="on" disabled>disabled</VueSwitch>
            </div>
            <div :style="title">Input</div>
            <div :style="row">
                <VueInput v-model="text" placeholder="normal" />
                <VueInput
                    v-model="empty"
                    placeholder="accent"
                    variant="accent"
                />
                <VueInput v-model="empty" placeholder="flat" variant="flat" />
                <VueInput
                    v-model="empty"
                    placeholder="warning"
                    variant="warning"
                />
                <VueInput v-model="empty" placeholder="disabled" disabled />
                <VueInput
                    v-model="empty"
                    placeholder="icons"
                    left-icon="i-carbon-search"
                    right-icon="i-carbon-close"
                />
            </div>
            <div :style="title">FormField</div>
            <div :style="row">
                <VueFormField v-model="text" message="normal" />
                <VueFormField v-model="text" status="danger" message="danger" />
                <VueFormField
                    v-model="text"
                    status="warning"
                    message="warning"
                />
                <VueFormField
                    v-model="text"
                    status="success"
                    message="success"
                />
            </div>
            <div :style="title">Icon / IcIcon / CodeBlock</div>
            <div :style="row">
                <VueIcon icon="i-carbon-add" />
                <VueIcon icon="i-mdi-chevron-down" />
                <VueIcIcon name="baseline-delete" style="font-size: 24px" />
                <VueCodeBlock :code="'line one\nline two'" lang="text" />
            </div>
            <div :style="title">Select</div>
            <div :style="row">
                <VueSelect v-model="selected" :options="options" />
            </div>
        </template>

        <template v-else-if="state === 'dialog'">
            <VueDialog :model-value="true" title="Dialog"
                >Dialog body</VueDialog
            >
        </template>
        <template v-else-if="state === 'drawer'">
            <VueDrawer :model-value="true">Drawer body</VueDrawer>
        </template>
        <template v-else-if="state === 'dropdown'">
            <div style="padding: 20px 0 0 200px">
                <VueDropdown label="Menu">
                    <template #popper>
                        <div
                            style="
                                padding: 4px;
                                display: flex;
                                flex-direction: column;
                                min-width: 140px;
                            "
                        >
                            <VueDropdownButton>First</VueDropdownButton>
                            <VueDropdownButton>Second</VueDropdownButton>
                        </div>
                    </template>
                </VueDropdown>
            </div>
        </template>
        <template v-else-if="state === 'tooltip'">
            <div style="padding: 60px 0 0 200px">
                <VueTooltip>
                    <VueButton>Hover target</VueButton>
                    <template #popper>Tooltip text</template>
                </VueTooltip>
            </div>
        </template>
    </div>
</template>
