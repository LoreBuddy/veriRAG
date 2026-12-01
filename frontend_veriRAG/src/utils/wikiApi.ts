import axios from 'axios';

export const wikiApiBaseUrl = (import.meta.env.VITE_WIKI_API ?? '').trim().replace(/\/+$/, '');

export const wikiApi = axios.create({
    baseURL: wikiApiBaseUrl,
    timeout: 60000,
    withCredentials: false,
});
