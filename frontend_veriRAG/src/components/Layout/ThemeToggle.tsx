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
                <span>{isLight ? '浅色模式' : '深色模式'}</span>
            </span>
            <button
                type="button"
                className="theme-toggle"
                role="switch"
                aria-checked={isLight}
                aria-label={isLight ? '切换为深色模式' : '切换为浅色模式'}
                onClick={onToggle}
            >
                <i className="fa-regular fa-sun theme-toggle-icon theme-toggle-sun" aria-hidden="true" />
                <i className="fa-regular fa-moon theme-toggle-icon theme-toggle-moon" aria-hidden="true" />
                <span className="theme-toggle-thumb" aria-hidden="true" />
            </button>
        </div>
    );
}
