import {useImageErrorFallback} from '../hooks/useImageErrorFallback';
import css from '../views/profile-link-panel/ProfileLinkPanel.module.less';

const HomeProfilePortrait = ({account}) => {
	const fallback = useImageErrorFallback();
	return <span className={css.portrait}>{account.name?.charAt(0)}
		{account.avatar && <img key={account.avatar} alt="" src={account.avatar} onError={fallback} />}
	</span>;
};

export default HomeProfilePortrait;
