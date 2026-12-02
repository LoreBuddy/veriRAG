import type { Theme } from '@/types/app';

interface ThemeToggleProps {
    theme: Theme;
    onToggle: () => void;
}

export default function ThemeToggle({ theme, onToggle }: ThemeToggleProps) {
    const isLight = theme === 'light';
    return (
        <div className="theme-control">
            <span className="theme-control-label">
                <i className={isLight ? 'fa-regular fa-sun' : 'fa-regular fa-moon'} />
                <span>{isLight ? 'Light color mode' : 'Dark Mode'}</span>
            </span>
            <button
                type="button"
                className="theme-toggle"
                role="switch"
                aria-checked={isLight}
                aria-label={isLight ? 'Switch to Dark Mode' : 'Switch to Lightcolor Mode'}
                onClick={onToggle}
            >
                <i className="fa-regular fa-sun theme-toggle-icon theme-toggle-sun" aria-hidden="true" />
                <i className="fa-regular fa-moon theme-toggle-icon theme-toggle-moon" aria-hidden="true" />
                <span className="theme-toggle-thumb" aria-hidden="true" />
            </button>
        </div>
    );
}
