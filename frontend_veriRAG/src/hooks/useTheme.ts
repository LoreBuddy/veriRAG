import { useEffect, useState } from 'react';
import type { Theme } from '@/types/app';

const STORAGE_KEY = 'supermew-theme';

export function useTheme() {
    const [theme, setTheme] = useState<Theme>(
        localStorage.getItem(STORAGE_KEY) === 'light' ? 'light' : 'dark'
    );

    useEffect(() => {
        document.documentElement.dataset.theme = theme;
        document.documentElement.style.colorScheme = theme;
        localStorage.setItem(STORAGE_KEY, theme);
    }, [theme]);

    const toggleTheme = () => setTheme((current) => (current === 'dark' ? 'light' : 'dark'));

    return { theme, toggleTheme };
}
