import '@unocss/reset/tailwind.css';
import { createApp } from 'vue';
import Gallery from './Gallery.vue';
import 'uno.css';

const params = new URLSearchParams(location.search);
document.documentElement.classList.toggle(
    'dark',
    params.get('theme') !== 'light'
);
document.documentElement.style.background =
    params.get('theme') === 'light' ? '#fff' : '#121212';
createApp(Gallery).mount('#app');
